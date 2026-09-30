# KakaoTalk share setup

The task page now has a KakaoTalk share button. It creates a text message from the selected date and that day's tasks. Kakao opens its share recipient picker; select Dad and press Send. Sending without the user's confirmation is not supported by Kakao's web share flow.

## One-time setup

1. Create an app in Kakao Developers.
2. Copy its JavaScript key into `kakao-config.js`, replacing `YOUR_KAKAO_JAVASCRIPT_KEY`.
3. Register the deployed Vercel host under the app's **JavaScript SDK domains**.
4. Add the shared page URL's host under **Product link management → Web domains**.
5. Redeploy the `todomate-vercel` folder.

Until a key is configured, the button falls back to the browser's native share sheet when available.
