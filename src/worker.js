import { EmailMessage } from "cloudflare:email";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/contact") {
      if (request.method === "POST") return handleContact(request, env);
      return new Response("Method Not Allowed", { status: 405 });
    }

    // 動画を見て手で打つ URL なので大文字小文字は問わない(/App は端末の自動大文字化で起きうる)
    const lower = url.pathname.toLowerCase();
    if (lower === "/app" || lower === "/app/") {
      return handleAppLink(request, env, url);
    }

    return env.ASSETS.fetch(request);
  },
};

// 年齢表アプリの「打ちやすい1本のURL」(動画に文字で出す・チャンネルのリンク欄に置く)。
// スマホなら OS を見てそのままストアへ、それ以外(PC・判定できない端末)は両方のボタンのページを出す。
// ?c=xxx でキャンペーン名を変えられる(App Store の ct / Play の utm_campaign に入る)
// /app という名前のアセットを置かないこと(アセットが先に返り、この Worker が呼ばれなくなる)
const NENNREI_PLAY = "https://play.google.com/store/apps/details?id=com.momizi.nennrei";
const NENNREI_APPSTORE_ID = "6822620712";
const APPSTORE_PROVIDER = "129614527";

function handleAppLink(request, env, url) {
  const ua = request.headers.get("User-Agent") ?? "";
  const raw = url.searchParams.get("c") ?? "";
  const campaign = /^[a-z0-9_]{1,40}$/i.test(raw) ? raw : "site_app";

  let target = null;
  if (/iPhone|iPod/.test(ua)) {
    // 日本語の端末は日本ストア(/jp/)。国なしだと米国ストア=英語ページになる
    const lang = (request.headers.get("Accept-Language") ?? "").toLowerCase();
    const country = lang.startsWith("ja") ? "/jp" : "";
    target = `https://apps.apple.com${country}/app/id${NENNREI_APPSTORE_ID}` +
      `?pt=${APPSTORE_PROVIDER}&ct=${campaign}&mt=8`;
  } else if (/Android/.test(ua)) {
    const referrer = encodeURIComponent(`utm_source=blue-crow365&utm_campaign=${campaign}`);
    target = `${NENNREI_PLAY}&referrer=${referrer}`;
  }

  if (target) {
    return new Response(null, {
      status: 302,
      headers: { Location: target, "Cache-Control": "no-store", Vary: "User-Agent" },
    });
  }
  // 振り分けられない端末(PC・iPad など)には両方のボタンのページ(/download/)を、URL は /app のまま見せる
  return env.ASSETS.fetch(new Request(new URL("/download/", url), request));
}

async function handleContact(request, env) {
  // 連投対策。バインディングが無い環境(ローカル等)では素通しにする
  if (env.CONTACT_LIMITER) {
    const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const { success } = await env.CONTACT_LIMITER.limit({ key: ip });
    if (!success) return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const formData = await request.formData();
    const name    = String(formData.get("name")    ?? "").trim().slice(0, 200);
    const email   = String(formData.get("email")   ?? "").trim().slice(0, 200);
    const message = String(formData.get("message") ?? "").trim().slice(0, 5000);

    // honeypot(画面に見えない欄)が埋まっていたらボット。成功を装って黙って捨てる
    // (エラーを返すと、ボット側が欄を空にして試し直す手がかりになるため)
    if (String(formData.get("website") ?? "").trim() !== "")
      return Response.json({ ok: true });

    // Cloudflare Turnstile。シークレット未設定のままだと誰も送れなくなるので、
    // そのときだけ確認を飛ばしてログに残す(wrangler secret put TURNSTILE_SECRET で設定)
    if (env.TURNSTILE_SECRET) {
      const token = String(formData.get("cf-turnstile-response") ?? "");
      if (!token || !(await verifyTurnstile(token, request, env)))
        return Response.json({ error: "captcha" }, { status: 403 });
    } else {
      console.warn("TURNSTILE_SECRET is not set; skipping Turnstile verification");
    }

    if (!name || !email || !message)
      return Response.json({ error: "missing" }, { status: 400 });

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return Response.json({ error: "invalid_email" }, { status: 400 });

    // Reply-To の表示名に入るので、アドレスを差し込める記号 (< > , ; " \) も落とす
    const safeName  = name.replace(/[\r\n]/g, " ").replace(/[<>,;"\\]/g, "");
    const safeEmail = email.replace(/[\r\n]/g, "");

    const subjectText  = `[bluecrow Studio] お問い合わせ: ${safeName}`;
    const subjectBytes = new TextEncoder().encode(subjectText);
    const subjectB64   = btoa(String.fromCharCode(...subjectBytes));

    const raw = [
      `From: bluecrow Studio <contact@blue-crow365.com>`,
      `To: momizi20152512@gmail.com`,
      `Reply-To: ${safeName} <${safeEmail}>`,
      `Subject: =?UTF-8?B?${subjectB64}?=`,
      `MIME-Version: 1.0`,
      `Content-Type: text/plain; charset=UTF-8`,
      `Content-Transfer-Encoding: 8bit`,
      ``,
      `お名前: ${safeName}`,
      `返信先: ${safeEmail}`,
      ``,
      `【お問い合わせ内容】`,
      message,
    ].join("\r\n");

    const msg = new EmailMessage(
      "contact@blue-crow365.com",
      "momizi20152512@gmail.com",
      raw
    );
    await env.CONTACT_EMAIL.send(msg);

    return Response.json({ ok: true });
  } catch (err) {
    console.error("contact send error:", err);
    return Response.json({ error: "send_failed" }, { status: 500 });
  }
}

async function verifyTurnstile(token, request, env) {
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET);
  body.append("response", token);
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) body.append("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
    });
    const data = await res.json();
    if (!data.success) console.warn("turnstile rejected:", data["error-codes"]);
    return data.success === true;
  } catch (err) {
    console.error("turnstile verify error:", err);
    return false;
  }
}
