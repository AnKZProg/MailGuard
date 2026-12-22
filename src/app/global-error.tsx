"use client";

/** Last resort, when the layout itself fails (usually the database): no app styles or components can be assumed here. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, padding: 24 }}>
        <main role="alert" style={{ maxWidth: 420, textAlign: "center", lineHeight: 1.5 }}>
          <h1 style={{ fontSize: 18 }}>MailGuard n&apos;arrive pas à démarrer cette page</h1>
          <p>Tes mails ne risquent rien. Réessaie, puis relance Lancer-MailGuard.bat si cela continue.</p>
          <button type="button" onClick={() => retry()} style={{ padding: "8px 16px", fontSize: 14 }}>
            Réessayer
          </button>
        </main>
      </body>
    </html>
  );
}
