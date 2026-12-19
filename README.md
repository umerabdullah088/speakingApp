# SpeakPath

An installable English conversation app for family practice. Suggested and custom topics, three levels, animated chat, optional speech, family profiles and progress.

## Free-only deployment

The hosted version uses Cloudflare Workers Free and Workers AI Free with the Llama 3.1 8B FP8 model. No separate AI API key, paid model or local model is needed. Keep the account on the **Free** plan. Do not activate Workers Paid, paid AI models, or paid AI Gateway credits.

Cloudflare currently lists 10,000 Neurons per day for Workers AI Free and 100,000 Worker requests per day on Workers Free. AI usage is shared across the account. The number of conversations depends on token usage. When AI capacity is exhausted, the app falls back to limited guided practice. No provider can promise unlimited free online AI or a full 30 minutes per person.

## Publish once from your computer

1. Create a free Cloudflare account at https://dash.cloudflare.com/ and keep Workers on Free.
2. Install Node.js 22 or newer. Extract the ZIP and open the `speakpath` folder in VS Code.
3. Open the terminal in that folder and run

```sh
npm install
npx wrangler login
npx wrangler secret put FAMILY_ACCESS_KEY
```

Choose a unique family access code of at least 16 characters when prompted. Keep it private. This code protects the app and its AI endpoint. Do not use an account password.

4. Deploy

```sh
npx wrangler deploy
```

Wrangler prints a `workers.dev` HTTPS link. Share that link and the family access code privately. If Cloudflare asks you to register a workers.dev subdomain, choose a free one in the dashboard. Do not purchase a domain or upgrade the plan.

5. Family members open the link, enter the access code and tap **Install SpeakPath**. On iPhone use Safari → Share → Add to Home Screen. On Android use Chrome → Install app or Add to Home screen. They can then launch it from the home screen.

## Important

The app is an installable progressive web app, not an App Store or Play Store package. Internet is needed for online AI. Speech recognition availability depends on the phone/browser and may use the device's online speech service. Conversation text is sent to Cloudflare when AI is enabled. Profiles and progress stay in each device's browser storage and do not sync. Guided mode uses simple rules and is less capable than AI.

Keep the account on Free to avoid usage charges. Free services can change their terms. The app does not enable paid services or purchase anything.

## Local preview

```sh
npm start
```

Open http://localhost:3000. This preview runs guided practice only. To test the actual AI before deploying, use `npm install`, create a private `.dev.vars` containing `FAMILY_ACCESS_KEY="your-long-family-code"`, then run `npx wrangler dev --remote`. Remote AI usage counts toward the free allowance. Never commit the access code.

## References

- https://developers.cloudflare.com/workers-ai/platform/pricing/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/workers-ai/configuration/bindings/

## Natural tutor voice

SpeakPath now offers Cloudflare's Deepgram Aura-2 English voices. In Settings, enable natural online voice and choose Asteria, Luna or Apollo. Read tutor replies aloud must also be enabled for automatic playback. The speaker button plays the last reply on demand.

Natural audio consumes the same free Workers AI allowance as chat. Aura-2 currently uses about 2,727 Neurons per 1,000 input characters. When unavailable, SpeakPath uses the device voice. Keep Workers on Free. On phones, tap the speaker button if automatic playback is blocked.

To update an existing deployment, replace worker.mjs and the public folder with the updated files in your existing project, then run npx wrangler deploy. The existing FAMILY_ACCESS_KEY secret remains on the same Worker.
