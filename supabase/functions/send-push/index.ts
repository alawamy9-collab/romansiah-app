import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function base64url(input: Uint8Array | string) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function pemToBytes(pem: string) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = atob(body);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function getGoogleAccessToken(serviceAccount: {client_email:string; private_key:string; token_uri?:string}) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({alg:"RS256",typ:"JWT"}));
  const claim = base64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: serviceAccount.token_uri || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = header + "." + claim;
  const key = await crypto.subtle.importKey(
    "pkcs8", pemToBytes(serviceAccount.private_key),
    {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned),
  ));
  const assertion = unsigned + "." + base64url(signature);
  const response = await fetch(serviceAccount.token_uri || "https://oauth2.googleapis.com/token", {
    method:"POST",
    headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({
      grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("Google OAuth token failed: " + JSON.stringify(result));
  return result.access_token as string;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", {headers:corsHeaders});
  if (request.method !== "POST") return new Response("Method not allowed", {status:405,headers:corsHeaders});

  const expectedSecret = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!expectedSecret || request.headers.get("x-push-webhook-secret") !== expectedSecret) {
    return new Response("Unauthorized", {status:401,headers:corsHeaders});
  }

  try {
    const payload = await request.json();
    const notification = payload.record || payload;
    const recipientId = notification.recipient_id;
    // Keep every operation in the in-app notification list, but send phone push alerts only for additions/creations.
    if (String(notification.operation_type).toUpperCase() !== "INSERT") {
      return new Response(JSON.stringify({ok:true,sent:0,skipped:"non-creation operation"}), {
        headers:{...corsHeaders,"Content-Type":"application/json"},
      });
    }
    const playSound = notification.sound_enabled === true;
    const team = notification.section_key === "team_messages" || notification.target_table === "team_messages";
    if (!recipientId) return new Response(JSON.stringify({ok:true,skipped:"missing recipient_id"}), {headers:{...corsHeaders,"Content-Type":"application/json"}});

    const serviceAccountRaw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceAccountRaw || !supabaseUrl || !serviceRoleKey) throw new Error("Missing server environment secrets");

    const serviceAccount = JSON.parse(serviceAccountRaw);
    const admin = createClient(supabaseUrl, serviceRoleKey, {auth:{persistSession:false}});
    const {data:devices,error} = await admin.from("user_push_tokens").select("id,token").eq("user_id",recipientId);
    if (error) throw error;
    if (!devices?.length) return new Response(JSON.stringify({ok:true,sent:0}), {headers:{...corsHeaders,"Content-Type":"application/json"}});

    const accessToken = await getGoogleAccessToken(serviceAccount);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;
    const results = await Promise.all(devices.map(async (device: {id:string;token:string}) => {
      const response = await fetch(endpoint, {
        method:"POST",
        headers:{Authorization:`Bearer ${accessToken}`,"Content-Type":"application/json"},
        body:JSON.stringify({
          message:{
            token:device.token,
            notification:{
              title:notification.title || "الرومانسية",
              body:notification.body || "لديك إشعار جديد",
            },
            android:{
              priority:"high",
              notification:{
                channel_id:playSound?(team?"romansiah_team_chat_v1":"romansiah_operations_add_v5"):"romansiah_operations_silent_v5",
                ...(playSound?{sound:team?"romansiah_team_notification":"romansiah_notification",default_sound:false}:{default_sound:false}),
              },
            },
            data:{notification_id:String(notification.id || ""),click_action:"FLUTTER_NOTIFICATION_CLICK"},
          },
        }),
      });
      const responseBody = await response.text();
      if (!response.ok && (responseBody.includes("UNREGISTERED") || responseBody.includes("registration-token-not-registered"))) {
        await admin.from("user_push_tokens").delete().eq("id",device.id);
      }
      return {ok:response.ok,status:response.status,body:response.ok?undefined:responseBody};
    }));

    const failed = results.filter((item) => !item.ok);
    if (failed.length) console.error("Some FCM sends failed:", failed);
    return new Response(JSON.stringify({ok:true,sent:results.filter((item)=>item.ok).length,failed:failed.length}), {
      headers:{...corsHeaders,"Content-Type":"application/json"},
    });
  } catch (error) {
    console.error("send-push failed:", error);
    return new Response(JSON.stringify({error:error instanceof Error ? error.message : String(error)}), {
      status:500,headers:{...corsHeaders,"Content-Type":"application/json"},
    });
  }
});
