// Vercel cron (zie vercel.json). Vercel stuurt bij elke cron-aanroep automatisch
// "Authorization: Bearer <CRON_SECRET>" mee als die omgevingsvariabele bestaat.
// Dezelfde sleutel staat in de Supabase Edge Function-secrets; send-reminders
// weigert elke aanroep zonder die sleutel.
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const response = await fetch(
    "https://bcsyjkbhimsvbzufczyu.supabase.co/functions/v1/send-reminders",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${secret}`,
      },
      body: JSON.stringify({}),
    }
  );

  const data = await response.json();
  res.status(response.status).json(data);
}
