import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BSD가 추천하는 로컬푸드파이터!",
  description: "7월 10일부터 17일까지 전주·임실 로컬푸드와 카페를 지도 한 장으로 즐기는 8일 미식 로드트립.",
  icons: {
    icon: "/brand/bsd-symbol-color.png",
    apple: "/brand/bsd-symbol-color.png",
  },
  openGraph: {
    title: "BSD 로컬푸드파이터",
    description: "전주와 임실을 달리는 게임형 로컬푸드 로드트립",
    type: "website",
    locale: "ko_KR",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "BSD 로컬푸드파이터 · 전주와 임실 8월 10일부터 16일까지",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "BSD 로컬푸드파이터",
    description: "전주와 임실을 달리는 게임형 로컬푸드 로드트립",
    images: ["/og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
