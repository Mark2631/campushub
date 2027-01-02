import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { AppProvider } from '../components/AppProvider';
import PWAInstallPrompt from '../components/PWAInstallPrompt';
import GoogleAnalytics from '../components/GoogleAnalytics';
import './globals.css';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://campustrader.co.ke'),
  verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION },
  title: 'CampusTrader | Campus Shopping in Kenya',
  description: 'Shop curated campus products in Kenya. CampusTrader reviews supplier submissions, confirms availability and coordinates delivery.',
  alternates: {
    canonical: 'https://campustrader.co.ke/',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'CampusTrader',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    title: 'CampusTrader | Campus Shopping in Kenya',
    description: 'Shop curated campus products in Kenya. CampusTrader reviews supplier submissions, confirms availability and coordinates delivery.',
    url: 'https://campustrader.co.ke/',
    siteName: 'CampusTrader',
    images: [
      {
        url: '/opengraph-image',
        width: 1200,
        height: 630,
        alt: 'CampusTrader marketplace preview',
      },
    ],
    locale: 'en_KE',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CampusTrader | Campus Shopping in Kenya',
    description: 'Shop curated campus products in Kenya. CampusTrader reviews supplier submissions, confirms availability and coordinates delivery.',
    images: ['/opengraph-image'],
  },
  icons: {
    // Keep a stable, raster PNG endpoint dedicated to Search crawlers.
    icon: [
      { url: '/favicon.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-icon/192', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/pwa-icon/180', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/favicon.png'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#020617',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <meta name="color-scheme" content="dark light" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var saved=localStorage.getItem('campustrader-theme');document.documentElement.classList.toggle('dark',saved!=='light');}catch(_){document.documentElement.classList.add('dark');}})();`,
          }}
        />
      </head>
      <body className="min-h-full overflow-x-hidden flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "@id": "https://campustrader.co.ke/#website",
                name: "CampusTrader",
                alternateName: ["Campus Trader", "campustrader.co.ke"],
                url: "https://campustrader.co.ke/",
                description: "A managed campus shopping platform in Kenya with curated products, coordinated orders and campus delivery.",
                inLanguage: "en-KE",
                publisher: { "@id": "https://campustrader.co.ke/#organization" }
              },
              {
                "@type": "Organization",
                "@id": "https://campustrader.co.ke/#organization",
                name: "CampusTrader",
                alternateName: "Campus Trader",
                url: "https://campustrader.co.ke/",
                logo: {
                  "@type": "ImageObject",
                  url: "https://campustrader.co.ke/pwa-icon/512",
                  width: 512,
                  height: 512
                }
              }
            ]
          }) }}
        />
        <AppProvider>
          <GoogleAnalytics />
          {children}
          <PWAInstallPrompt />
        </AppProvider>
      </body>
    </html>
  );
}
