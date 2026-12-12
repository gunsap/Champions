"use client";

/** Last-resort screen if even the app frame fails, so the app never stays blank. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 24, textAlign: "center" }}>
        <p style={{ fontSize: 18, fontWeight: 700 }}>Something went wrong</p>
        <p style={{ color: "#667085" }}>Check your connection and try again.</p>
        <button onClick={() => reset()} style={{ marginRight: 8, padding: "10px 16px" }}>Try again</button>
        <button onClick={() => window.location.reload()} style={{ padding: "10px 16px" }}>Reload app</button>
      </body>
    </html>
  );
}
