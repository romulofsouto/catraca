import type { Metadata, Viewport } from "next";
import {
  Atkinson_Hyperlegible,
  Atkinson_Hyperlegible_Mono,
  Bricolage_Grotesque,
} from "next/font/google";
import { Cabecalho } from "./_components/cabecalho";
import { TemaDoSistema } from "./_components/tema-do-sistema";
import "./tokens.css";
import "./bundle.css";

// `tokens.css` usa as famílias pelo nome; aqui o aplicativo passa a servi-las.
const titulo = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--fonte-app-titulo",
});
const texto = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--fonte-app-texto",
});
const codigo = Atkinson_Hyperlegible_Mono({
  subsets: ["latin"],
  variable: "--fonte-app-codigo",
  preload: false,
  // O Next.js não tem as medidas desta fonte para gerar uma alternativa ajustada.
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: { default: "Catraca", template: "%s · Catraca" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Roda antes da primeira pintura, para o tema escuro não piscar em claro.
const THEME_SCRIPT = `if(matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.dataset.theme="dark"`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${titulo.variable} ${texto.variable} ${codigo.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <TemaDoSistema />
        <div className="ct">
          <Cabecalho />
          {children}
        </div>
      </body>
    </html>
  );
}
