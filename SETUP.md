# Turning on the Claude box

The site already works without any of this. Until these steps are done, the live site
shows menus, settings, options and swaps, and hides sign-in, typing, photos and the calendar.
Sign-in and the calendar appear after steps 1 and 2, and typing and photos after step 3.

You need three accounts. Make them yourself, and **never paste a key or password into a
chat, the code or GitHub**. Keys only go in Vercel: your project → Settings →
Environment Variables. After adding or changing one, redeploy the site.

## 1. Database (Neon, through Vercel)

It remembers accounts, daily limits, photo numbers and the days people save to their calendar.

1. In Vercel, open the blean project → Storage → Create Database → Neon. Pick the free plan.
2. Connect it to the blean project. Vercel adds `DATABASE_URL` for you.

## 2. Sign-in (Google)

1. Go to console.cloud.google.com and make a project called Bruin Lean.
2. Open Google Auth Platform. App name: Bruin Lean. Audience: **External**.
3. Under Clients, create a client of type **Web application**. Add these redirect addresses:
   - `https://blean.vercel.app/api/auth/callback/google`
   - `http://127.0.0.1:3100/api/auth/callback/google`
4. Google shows a client ID and a client secret. Add them in Vercel as
   `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
5. Under Audience, press **Publish app**. Otherwise only people you list can sign in.
6. Make up the site's own secret by running this in a terminal, then add the result in
   Vercel as `BETTER_AUTH_SECRET`. Don't change it later, or everyone gets signed out
   and today's limits start over.

   ```bash
   openssl rand -base64 32
   ```

**Not proven yet:** whether UCLA lets student Google accounts sign in to outside apps.
Try your own account first. If UCLA blocks it, we'll need another way to check for UCLA.

## 3. Claude

This is separate from a claude.ai subscription.

1. Go to platform.claude.com, make an account and add $5 of credit.
2. Set a monthly **spend limit of $25**. This is the backstop if our own limits ever fail.
3. Turn off auto-reload for credits, so it can't refill by itself.
4. Create an API key and add it in Vercel as `ANTHROPIC_API_KEY`.

## 4. Pick the Claude model

`npm run compare-models` shows the price for free. With `-- --spend` it sends 30 student
messages to all three models and stops around $4. It needs the key in a file called
`.env.local` on this computer (copy `.env.example`; Git ignores it).

Then add `CLAUDE_MODEL` in Vercel with the winner. Without it, Bruin Lean uses `claude-opus-5-6`.

## Before telling lots of people

- **Menus:** the live site only has the menus that were saved when you last published it. New ones are saved
  on your computer each day, so this needs fixing first. Ask Claude to do it.
- **The name:** UCLA protects the word "Bruin" (its Policy 110). Ask for permission at marks.ucla.edu, and keep
  "Not run by UCLA" at the bottom of the site.
- **Your words:** the text under the home page is a placeholder. It's in `app/story.jsx`.
- Vercel's free plan is for personal, non-commercial sites only.
- Ask UCLA Dining and Panda Express if they're okay with their numbers being used.
- Turn on two-factor login for GitHub, Vercel, Google and Claude.
