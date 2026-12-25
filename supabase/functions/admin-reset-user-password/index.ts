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

  const caller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return json({ error: "جلسة الدخول غير صالحة" }, 401);

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: manager, error: managerError } = await admin.from("profiles")
    .select("id,role,branch_id,is_active").eq("id", authData.user.id).single();
  if (managerError || !manager?.is_active || !["owner", "manager"].includes(manager.role) || !manager.branch_id) {
    return json({ error: "تغيير كلمات المرور متاح لمدير الفرع فقط" }, 403);
  }

  let body: { user_id?: string; password?: string };
  try { body = await req.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة" }, 400); }
  const userId = body.user_id || "";
  const password = body.password || "";
  if (!userId) return json({ error: "اختر المستخدم" }, 400);
  if (password.length < 8) return json({ error: "كلمة المرور يجب ألا تقل عن 8 أحرف" }, 400);

  const { data: target, error: targetError } = await admin.from("profiles")
    .select("id,branch_id,role").eq("id", userId).single();
  if (targetError || !target || target.branch_id !== manager.branch_id || target.role === "owner") {
    return json({ error: "المستخدم غير موجود في فرعك أو لا يمكن تغيير كلمة مروره" }, 403);
  }
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) return json({ error: error.message }, 400);
  return json({ success: true });
});
