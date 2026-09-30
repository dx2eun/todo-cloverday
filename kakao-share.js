(() => {
  const button = document.createElement("button");
  button.id = "shareKakao";
  button.type = "button";
  button.textContent = "\uCE74\uCE74\uC624\uD1A1\uC73C\uB85C \uACC4\uD68D \uACF5\uC720";
  button.setAttribute("aria-label", "Share this day's plan with KakaoTalk");
  button.style.cssText = "border:0;border-radius:10px;padding:11px 15px;background:#fee500;color:#191919;font-weight:700;cursor:pointer;margin-top:10px";
  const daytop = document.querySelector(".daytop");
  if (daytop) daytop.append(button);

  const keyValue = window.TODOMATE_KAKAO_KEY || "";
  const ready = window.Kakao && keyValue && !keyValue.includes("YOUR_KAKAO");
  if (ready && !Kakao.isInitialized()) Kakao.init(keyValue);

  button.addEventListener("click", async () => {
    const date = key(chosen);
    const tasks = (db.tasks[date] || []).filter((task) => !task.skipped);
    const title = dateText(chosen);
    const lines = tasks.length
      ? tasks.map((task) => `${task.done ? "[x]" : "[ ]"} ${task.text}`)
      : ["\uC544\uC9C1 \uB4F1\uB85D\uD55C \uD560 \uC77C\uC774 \uC5C6\uC5B4\uC694."];
    const text = `${title}\n\n${lines.join("\n")}`.slice(0, 200);
    const url = location.href.split("#")[0];
    if (window.Kakao && Kakao.isInitialized()) {
      try {
        Kakao.Share.sendDefault({
          objectType: "text",
          text,
          link: { webUrl: url, mobileWebUrl: url }
        });
      } catch (error) {
        toast("KakaoTalk share failed. Check the JavaScript key and registered domain.");
      }
      return;
    }
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); }
      catch (error) { if (error.name !== "AbortError") toast("Sharing was not available."); }
    } else {
      toast("Set the Kakao JavaScript key in kakao-config.js to enable KakaoTalk sharing.");
    }
  });
})();
