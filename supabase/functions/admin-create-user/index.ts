import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) return json({ error: "Missing server service-role configuration" }, 500);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "يجب تسجيل الدخول أولاً" }, 401);

  const callerClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: authData, error: authError } = await callerClient.auth.getUser();
  if (authError || !authData.user) return json({ error: "جلسة الدخول غير صالحة" }, 401);

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: manager, error: managerError } = await admin
    .from("profiles").select("id,role,branch_id,is_active")
    .eq("id", authData.user.id).single();
  if (managerError || !manager?.is_active || !["owner", "manager"].includes(manager.role) || !manager.branch_id) {
    return json({ error: "إنشاء المستخدمين متاح لمدير الفرع فقط" }, 403);
  }

  let body: { full_name?: string; username?: string; phone?: string; password?: string; role?: string; cash_box_id?: string | null; permissions?: {section_key:string;can_access:boolean}[] };
  try { body = await req.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة" }, 400); }
  const fullName = (body.full_name || "").trim();
  const username = (body.phone || body.username || "").replace(/[^0-9]/g, "");
  const password = body.password || "";
  const role = body.role || "employee";
  const cashBoxId = body.cash_box_id || null;
  if (fullName.length < 2) return json({ error: "اسم المستخدم مطلوب" }, 400);
  if (!/^\d{7,15}$/.test(username)) return json({ error: "أدخل رقم هاتف صحيحاً من 7 إلى 15 رقماً" }, 400);
  if (password.length < 8) return json({ error: "كلمة المرور يجب ألا تقل عن 8 أحرف" }, 400);
  if (!["employee", "supervisor", "manager"].includes(role)) return json({ error: "الدور المحدد غير مسموح" }, 400);
  if (cashBoxId) {
    const { data: box } = await admin.from("cash_boxes").select("id").eq("id", cashBoxId).eq("branch_id", manager.branch_id).maybeSingle();
    if (!box) return json({ error: "الصندوق المحدد لا يتبع فرعك" }, 400);
  }

  const email = username + "@romansiah.app";
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: fullName, username, phone: username },
  });
  if (createError || !created.user) return json({ error: createError?.message || "تعذر إنشاء حساب الدخول" }, 400);

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id, full_name: fullName, role, branch_id: manager.branch_id,
    department_id: null, cash_box_id: cashBoxId, phone: username, is_active: true,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return json({ error: "تم التراجع عن إنشاء الحساب: " + profileError.message }, 400);
  }
  const allowedSections = ["delivery","nutrition","warehouse","violations","documents","reports","settings"];
  const requested = Array.isArray(body.permissions) ? body.permissions : [];
  const permissionRows = allowedSections.map(section_key => ({
    user_id: created.user.id, branch_id: manager.branch_id, section_key,
    can_access: requested.find(x => x.section_key === section_key)?.can_access ?? false,
  }));
  const { error: permissionsError } = await admin.from("user_section_permissions").insert(permissionRows);
  if (permissionsError) {
    await admin.from("profiles").delete().eq("id", created.user.id);
    await admin.auth.admin.deleteUser(created.user.id);
    return json({ error: "تم التراجع عن إنشاء الحساب بسبب تعذر حفظ الصلاحيات: " + permissionsError.message }, 400);
  }
  return json({ success: true, user_id: created.user.id, username, phone: username, full_name: fullName });
});
