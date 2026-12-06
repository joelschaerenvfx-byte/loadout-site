// A friend's invite link: loadoutlifting.ch/f/#CODE. The code stays in the fragment, which is
// never sent to the server, and goes to the app only when Open LoadOut is tapped.
(() => {
  if (window.top !== window.self) {
    document.body.textContent = "";
    return;
  }
  const T = {
    en: { title: "A friend invited you", text: "Open LoadOut to add them. You'll see each other's new records, streak milestones and earned icons, never your training.", open: "Open LoadOut", get: "Don't have LoadOut? Get it on the App Store", badTitle: "This invite doesn't work", badText: "Open the link exactly as your friend sent it." },
    de: { title: "Jemand hat dich eingeladen", text: "Öffne LoadOut, um die Person hinzuzufügen. Ihr seht gegenseitig neue Rekorde, Serien-Meilensteine und verdiente Icons, nie dein Training.", open: "LoadOut öffnen", get: "Noch kein LoadOut? Im App Store laden", badTitle: "Diese Einladung funktioniert nicht", badText: "Öffne den Link genau so, wie er dir geschickt wurde." },
    es: { title: "Alguien te ha invitado", text: "Abre LoadOut para añadirle. Veréis vuestros nuevos récords, hitos de racha e iconos ganados, nunca tu entreno.", open: "Abrir LoadOut", get: "¿No tienes LoadOut? Descárgalo en el App Store", badTitle: "Esta invitación no funciona", badText: "Abre el enlace tal como te lo enviaron." },
    ru: { title: "Тебя пригласили", text: "Открой LoadOut, чтобы добавить друга. Вы будете видеть новые рекорды, вехи серии и заработанные иконки друг друга, но не твои тренировки.", open: "Открыть LoadOut", get: "Нет LoadOut? Скачай в App Store", badTitle: "Это приглашение не работает", badText: "Открой ссылку точно в том виде, в каком её прислали." },
    zh: { title: "好友邀请了你", text: "打开 LoadOut 添加好友。你们会看到彼此的新纪录、连续训练里程碑和获得的图标，但看不到你的训练。", open: "打开 LoadOut", get: "还没有 LoadOut？前往 App Store 下载", badTitle: "此邀请无效", badText: "请按好友发来的原样打开链接。" },
  };
  const lang = (navigator.language || "en").slice(0, 2);
  const t = T[lang] || T.en;
  document.documentElement.lang = T[lang] ? lang : "en";
  const code = location.hash.slice(1);
  const valid = /^[A-Za-z0-9_-]{12,32}$/.test(code);
  document.getElementById("title").textContent = valid ? t.title : t.badTitle;
  document.getElementById("text").textContent = valid ? t.text : t.badText;
  document.getElementById("quiet").textContent = t.get;
  if (valid) {
    const key = document.getElementById("key");
    key.href = "loadout://friend?code=" + encodeURIComponent(code);
    key.textContent = t.open;
    key.hidden = false;
  }
})();
