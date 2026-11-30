// The page an account email's button opens. The email's token comes in the address's
// fragment (#token_hash=…&type=…&lang=…), which never leaves the browser, and is only used on a
// tap: Open LoadOut hands it to the app, which confirms and signs in; on a computer, Confirm
// email checks it with Supabase here. A mail filter that opens every link uses nothing up.
(() => {
  // Never inside another site's frame: a page there could trick a tap on Confirm.
  if (window.top !== window.self) {
    document.body.textContent = "";
    return;
  }

  const SUPABASE = "https://ygchqkvqcvfcbuytrrvj.supabase.co";
  // The app's publishable key: made to be public, limited by the project's security rules.
  const KEY = "sb_publishable_ghK4HOSdCZReUv5AEXdygg__76pvshX";

  const T = {
    en: {
      confirmTitle: "Confirm your email",
      confirmPhone: "Open LoadOut to finish. The app confirms your address and signs you in.",
      confirmComputer: "Confirm your address here, then sign in to LoadOut on your iPhone with your email and password.",
      openApp: "Open LoadOut",
      confirm: "Confirm Email",
      confirming: "Confirming…",
      confirmHere: "Not on your iPhone? Confirm here",
      confirmedTitle: "Email confirmed",
      confirmedText: "Your LoadOut account is ready. Sign in on your iPhone with your email and password.",
      resetTitle: "Choose a new password",
      resetPhone: "Open LoadOut: it asks for your new password and signs you in.",
      resetComputerTitle: "Open this on your iPhone",
      resetComputer: "A new password is set in the LoadOut app. Open the email on your iPhone and tap the button there. The link works for one hour.",
      expiredTitle: "This link no longer works",
      expiredConfirm: "It's more than an hour old or was already used. If you can't sign in yet, open LoadOut and tap Send the link again.",
      failedTitle: "That didn't work",
      failedText: "LoadOut couldn't be reached. Check your connection and try again.",
      tryAgain: "Try Again",
      missingTitle: "Open the link from your email",
      missingText: "This page finishes what a LoadOut email starts. Tap the button in the email to come here.",
      help: "Need help?",
    },
    de: {
      confirmTitle: "Bestätige deine E-Mail",
      confirmPhone: "Öffne LoadOut, um abzuschließen. Die App bestätigt deine Adresse und meldet dich an.",
      confirmComputer: "Bestätige deine Adresse hier und melde dich danach auf deinem iPhone mit E-Mail und Passwort bei LoadOut an.",
      openApp: "LoadOut öffnen",
      confirm: "E-Mail bestätigen",
      confirming: "Wird bestätigt …",
      confirmHere: "Nicht auf dem iPhone? Hier bestätigen",
      confirmedTitle: "E-Mail bestätigt",
      confirmedText: "Dein LoadOut-Account ist bereit. Melde dich auf deinem iPhone mit E-Mail und Passwort an.",
      resetTitle: "Neues Passwort wählen",
      resetPhone: "Öffne LoadOut: Die App fragt nach deinem neuen Passwort und meldet dich an.",
      resetComputerTitle: "Öffne das auf deinem iPhone",
      resetComputer: "Ein neues Passwort legst du in der LoadOut-App fest. Öffne die E-Mail auf deinem iPhone und tippe dort auf den Button. Der Link ist eine Stunde gültig.",
      expiredTitle: "Dieser Link funktioniert nicht mehr",
      expiredConfirm: "Er ist älter als eine Stunde oder wurde schon benutzt. Wenn du dich noch nicht anmelden kannst, öffne LoadOut und tippe auf „Link erneut senden“.",
      failedTitle: "Das hat nicht geklappt",
      failedText: "LoadOut ist gerade nicht erreichbar. Prüfe deine Verbindung und versuch es noch einmal.",
      tryAgain: "Erneut versuchen",
      missingTitle: "Öffne den Link aus deiner E-Mail",
      missingText: "Diese Seite schließt ab, was eine LoadOut-E-Mail beginnt. Tippe auf den Button in der E-Mail, um hierherzukommen.",
      help: "Hilfe",
    },
    es: {
      confirmTitle: "Confirma tu email",
      confirmPhone: "Abre LoadOut para terminar. La app confirma tu dirección e inicia tu sesión.",
      confirmComputer: "Confirma tu dirección aquí y luego inicia sesión en LoadOut en tu iPhone con tu email y contraseña.",
      openApp: "Abrir LoadOut",
      confirm: "Confirmar email",
      confirming: "Confirmando…",
      confirmHere: "¿No estás en tu iPhone? Confirma aquí",
      confirmedTitle: "Email confirmado",
      confirmedText: "Tu cuenta de LoadOut está lista. Inicia sesión en tu iPhone con tu email y contraseña.",
      resetTitle: "Elige una nueva contraseña",
      resetPhone: "Abre LoadOut: te pide la nueva contraseña e inicia tu sesión.",
      resetComputerTitle: "Ábrelo en tu iPhone",
      resetComputer: "La nueva contraseña se elige en la app LoadOut. Abre el email en tu iPhone y toca el botón allí. El enlace funciona durante una hora.",
      expiredTitle: "Este enlace ya no funciona",
      expiredConfirm: "Tiene más de una hora o ya se usó. Si aún no puedes iniciar sesión, abre LoadOut y toca «Reenviar el enlace».",
      failedTitle: "No funcionó",
      failedText: "No se pudo conectar con LoadOut. Revisa tu conexión e inténtalo de nuevo.",
      tryAgain: "Reintentar",
      missingTitle: "Abre el enlace de tu email",
      missingText: "Esta página termina lo que empieza un email de LoadOut. Toca el botón del email para llegar aquí.",
      help: "¿Necesitas ayuda?",
    },
    ru: {
      confirmTitle: "Подтверди почту",
      confirmPhone: "Открой LoadOut, чтобы закончить. Приложение подтвердит адрес и выполнит вход.",
      confirmComputer: "Подтверди адрес здесь, а потом войди в LoadOut на iPhone с почтой и паролем.",
      openApp: "Открыть LoadOut",
      confirm: "Подтвердить почту",
      confirming: "Подтверждаем…",
      confirmHere: "Не на iPhone? Подтвердить здесь",
      confirmedTitle: "Почта подтверждена",
      confirmedText: "Аккаунт LoadOut готов. Войди на iPhone с почтой и паролем.",
      resetTitle: "Выбери новый пароль",
      resetPhone: "Открой LoadOut: приложение попросит новый пароль и выполнит вход.",
      resetComputerTitle: "Открой это на iPhone",
      resetComputer: "Новый пароль задаётся в приложении LoadOut. Открой письмо на iPhone и нажми кнопку там. Ссылка действует один час.",
      expiredTitle: "Ссылка больше не работает",
      expiredConfirm: "Ей больше часа, или она уже использована. Если войти пока не получается, открой LoadOut и нажми «Отправить ссылку ещё раз».",
      failedTitle: "Не получилось",
      failedText: "Не удалось связаться с LoadOut. Проверь подключение и попробуй снова.",
      tryAgain: "Попробовать снова",
      missingTitle: "Открой ссылку из письма",
      missingText: "Эта страница завершает то, что начинает письмо LoadOut. Нажми кнопку в письме, чтобы попасть сюда.",
      help: "Нужна помощь?",
    },
    zh: {
      confirmTitle: "确认你的邮箱",
      confirmPhone: "打开 LoadOut 完成操作。App 会确认你的地址并为你登录。",
      confirmComputer: "在这里确认你的地址，然后在 iPhone 上用邮箱和密码登录 LoadOut。",
      openApp: "打开 LoadOut",
      confirm: "确认邮箱",
      confirming: "正在确认…",
      confirmHere: "不在 iPhone 上？在这里确认",
      confirmedTitle: "邮箱已确认",
      confirmedText: "你的 LoadOut 账户已准备就绪。请在 iPhone 上用邮箱和密码登录。",
      resetTitle: "设置新密码",
      resetPhone: "打开 LoadOut：它会请你设置新密码并为你登录。",
      resetComputerTitle: "请在 iPhone 上打开",
      resetComputer: "新密码需要在 LoadOut App 中设置。请在 iPhone 上打开这封邮件并轻点其中的按钮。链接一小时内有效。",
      expiredTitle: "此链接已失效",
      expiredConfirm: "链接已超过一小时或已被使用。如果你还无法登录，请打开 LoadOut 并轻点“重新发送链接”。",
      failedTitle: "操作未成功",
      failedText: "无法连接到 LoadOut。请检查网络后重试。",
      tryAgain: "重试",
      missingTitle: "请打开邮件中的链接",
      missingText: "此页面用于完成 LoadOut 邮件中的操作。请轻点邮件中的按钮来到这里。",
      help: "需要帮助？",
    },
  };

  const flow = document.documentElement.dataset.flow === "reset" ? "reset" : "confirm";
  const params = new URLSearchParams(location.hash.slice(1));
  const lang = pickLanguage(params.get("lang") || navigator.language || "en");
  const t = T[lang];
  document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;

  // Only what the email can carry: a hex hash (with Supabase's pkce_ prefix) and a known type.
  const tokenHash = /^[A-Za-z0-9_-]{8,200}$/.test(params.get("token_hash") || "") ? params.get("token_hash") : null;
  const type = flow === "reset"
    ? (params.get("type") === "recovery" ? "recovery" : null)
    : (["signup", "email"].includes(params.get("type")) ? params.get("type") : null);

  const onPhone = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const $ = (id) => document.getElementById(id);
  const ui = { mark: $("mark"), done: $("done"), title: $("title"), text: $("text"), key: $("key"), quiet: $("quiet") };
  $("help").textContent = t.help;

  function show({ title, text, key, quiet, done = false }) {
    ui.title.textContent = title;
    ui.text.textContent = text;
    document.title = `${title} · LoadOut`;
    ui.mark.hidden = done;
    ui.done.hidden = !done;
    setControl(ui.key, key);
    setControl(ui.quiet, quiet);
  }

  // A control is a link ({ label, href }) or an action ({ label, action }), or nothing.
  function setControl(element, control) {
    element.hidden = !control;
    element.onclick = null;
    element.removeAttribute("href");
    element.removeAttribute("aria-disabled");
    element.classList.remove("busy");
    if (!control) return;
    element.textContent = control.label;
    if (control.href) {
      element.href = control.href;
    } else {
      element.href = "#";
      element.onclick = (event) => { event.preventDefault(); control.action(); };
    }
  }

  const appLink = () => flow === "reset"
    ? `loadout://reset-password?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`
    : `loadout://login-callback?token_hash=${encodeURIComponent(tokenHash)}&type=${type}`;

  function start() {
    if (!tokenHash || !type) {
      return show({ title: t.missingTitle, text: t.missingText });
    }
    if (flow === "reset") {
      return onPhone
        ? show({ title: t.resetTitle, text: t.resetPhone, key: { label: t.openApp, href: appLink() } })
        : show({ title: t.resetComputerTitle, text: t.resetComputer });
    }
    if (onPhone) {
      show({
        title: t.confirmTitle, text: t.confirmPhone,
        key: { label: t.openApp, href: appLink() },
        quiet: { label: t.confirmHere, action: confirmHere },
      });
    } else {
      show({ title: t.confirmTitle, text: t.confirmComputer, key: { label: t.confirm, action: confirmHere } });
    }
  }

  let busy = false;
  async function confirmHere() {
    if (busy) return;
    busy = true;
    ui.key.textContent = t.confirming;
    ui.key.setAttribute("aria-disabled", "true");
    ui.key.classList.add("busy");
    ui.quiet.hidden = true;
    try {
      const response = await fetch(`${SUPABASE}/auth/v1/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: KEY },
        body: JSON.stringify({ type, token_hash: tokenHash }),
      });
      if (response.ok) {
        const body = await response.json().catch(() => ({}));
        // Confirming also opens a session; this page has no use for it, so it ends here.
        if (body.access_token) {
          fetch(`${SUPABASE}/auth/v1/logout?scope=local`, {
            method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${body.access_token}` },
          }).catch(() => {});
        }
        history.replaceState(null, "", location.pathname);
        show({
          title: t.confirmedTitle, text: t.confirmedText, done: true,
          key: onPhone ? { label: t.openApp, href: "loadout://open" } : null,
        });
      } else if (response.status >= 400 && response.status < 500) {
        show({ title: t.expiredTitle, text: t.expiredConfirm });
      } else {
        throw new Error(String(response.status));
      }
    } catch {
      show({ title: t.failedTitle, text: t.failedText, key: { label: t.tryAgain, action: confirmHere } });
    } finally {
      busy = false;
    }
  }

  function pickLanguage(tag) {
    const base = String(tag).toLowerCase().split(/[-_]/)[0];
    return T[base] ? base : "en";
  }

  start();
})();
