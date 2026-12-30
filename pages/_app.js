import { SessionProvider } from "next-auth/react";
import { LanguageProvider } from "../lib/i18n";
import "../styles/globals.css";

export default function App({ Component, pageProps: { session, ...pageProps } }) {
  return (
    <SessionProvider session={session}>
      <LanguageProvider initialLang={pageProps.lang}>
        <Component {...pageProps} />
      </LanguageProvider>
    </SessionProvider>
  );
}
