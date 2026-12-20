import './globals.css'
import ComplianceModeProvider from '../components/ComplianceModeProvider'
import FeatureAccessProvider from '../components/FeatureAccessProvider'
import SponsorProvider from '../components/SponsorProvider'
import SponsorWidget from '../components/SponsorWidget'
import { isComplianceModeEnabled } from '../lib/complianceMode'
import { isMembershipEnabled, isMembershipTestMode } from '../lib/membershipConfig'

export const dynamic = 'force-dynamic'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://think-tank.example.com'

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export function generateMetadata() {
  const complianceMode = isComplianceModeEnabled();
  const title = complianceMode
    ? '大师吵股 · AI财经数据与投研工作台'
    : '大师吵股 - AI投资大师智囊团：大师实盘联赛、大师PK、巴菲特早餐、财报解读、缠论短线、大师选股池、选股策略大赏、纳瓦尔知识学堂';
  const description = complianceMode
    ? '提供大师PK（多视角研究版）、巴菲特的早餐（资讯研究版）、基础面研究、芒格教你读财报、纳瓦尔知识学堂、供应链瓶颈分析、行业周期分析、我的自选股与指数统计等工具；不提供证券投资咨询、个股推荐、买卖建议、目标价或收益预测。'
    : '大师吵股汇聚巴菲特、利弗莫尔、威科夫、达瓦斯等投资大师。大师实盘联赛公开赛邀请六位已故历史投机大师，按真实 A 股行情模拟 10 万元投资比赛；另有大师PK、巴菲特的早餐、芒格财报解读、缠论短线、大师选股池、选股策略大赏、纳瓦尔知识学堂等功能。';

  return {
    title,
    description,
    keywords: complianceMode
      ? '大师PK,巴菲特的早餐,基础面研究,芒格教你读财报,纳瓦尔知识学堂,供应链瓶颈分析,行业周期分析,财报解读,资讯整理,自选股,指数脱水'
      : '大师吵股,大师实盘联赛,利弗莫尔,威科夫,达瓦斯,杰拉尔德勒布,科斯托拉尼,伯纳德巴鲁克,真实行情,模拟交易,大师PK,巴菲特早餐,新闻解读,事件穿透,芒格读财报,财报解读,缠论,短线分析,大师选股池,选股策略,高赞选股策略,知乎选股,纳瓦尔,知识学堂,投资大师,投资决策,AI投资顾问',
    authors: [{ name: '大师吵股团队' }],
    creator: '大师吵股',
    publisher: '大师吵股',
    applicationName: '大师吵股',
    generator: 'Next.js',
    referrer: 'origin-when-cross-origin',
    formatDetection: {
      email: false,
      address: false,
      telephone: false,
    },
    metadataBase: new URL(siteUrl),
    alternates: {
      canonical: '/',
    },
    openGraph: {
      title: complianceMode ? '大师吵股 · AI财经数据与投研工作台' : '大师吵股 - 世界投资大师智囊团',
      description,
      url: '/',
      siteName: '大师吵股',
      locale: 'zh_CN',
      type: 'website',
      images: [
        {
          url: '/og-image.png',
          width: 1200,
          height: 630,
          alt: complianceMode ? '大师吵股 · 财经数据与投研工作台' : '大师吵股 - 世界投资大师智囊团',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: complianceMode ? '大师吵股 · AI财经数据与投研工作台' : '大师吵股 - 世界投资大师智囊团',
      description,
      images: ['/og-image.png'],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    verification: {
      google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
      other: {
        'baidu-site-verification':
          process.env.NEXT_PUBLIC_BAIDU_SITE_VERIFICATION || 'codeva-SZct0NDaHJ',
        'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION || undefined,
      },
    },
  }
}

export default function RootLayout({ children }) {
  const complianceMode = isComplianceModeEnabled();
  const membershipEnabled = isMembershipEnabled();
  const membershipTestMode = isMembershipTestMode();
  const structuredData = complianceMode
    ? {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebSite',
            name: '大师吵股',
            alternateName: 'Think Tank Research Workspace',
            url: siteUrl,
            inLanguage: 'zh-CN',
            description: 'AI 财经数据与投研工作台：大师PK研究版、巴菲特的早餐研究版、基础面研究、财报解读、供应链研究、行业周期、自选股与指数统计',
          },
          {
            '@type': 'WebApplication',
            name: '大师吵股',
            applicationCategory: 'FinanceApplication',
            url: siteUrl,
            operatingSystem: 'Web',
            description: '提供财经信息整理、数据展示与投资知识学习工具，不提供证券投资咨询',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' },
          },
          {
            '@type': 'ItemList',
            name: '大师吵股合规工具',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: '大师PK', description: '多视角研究版：整理事实、分歧、风险与待验证问题' },
              { '@type': 'ListItem', position: 2, name: '巴菲特的早餐', description: '资讯研究版：事实、时间线、影响链与待验证问题' },
              { '@type': 'ListItem', position: 3, name: '基础面研究', description: '商业模式、财务数据、现金流、竞争与风险' },
              { '@type': 'ListItem', position: 4, name: '芒格教你读财报', description: '财报与公告事实、数据口径和待核验问题整理' },
              { '@type': 'ListItem', position: 5, name: '纳瓦尔知识学堂', description: '投资与财务通识学习' },
              { '@type': 'ListItem', position: 6, name: '供应链瓶颈分析', description: '产业链层级、卡点假设与核验路径' },
              { '@type': 'ListItem', position: 7, name: '行业周期分析', description: '行业周期指标与公司经营传导数据' },
              { '@type': 'ListItem', position: 8, name: '我的自选股', description: '用户自选股行情统计与持仓指标' },
              { '@type': 'ListItem', position: 9, name: '上证指数脱水', description: '指数与市场样本的结构统计' },
            ],
          },
        ],
      }
    : {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebSite',
            name: '大师吵股',
            alternateName: 'Master Debate AI',
            url: siteUrl,
            inLanguage: 'zh-CN',
            description: 'AI 投资大师智囊团：大师实盘联赛、大师PK、巴菲特早餐新闻解读、芒格财报解读、缠论短线、大师选股池、选股策略大赏',
          },
          {
            '@type': 'WebApplication',
            name: '大师吵股',
            applicationCategory: 'FinanceApplication',
            url: siteUrl,
            operatingSystem: 'Web',
            description: 'AI 模拟巴菲特等投资大师进行多角度分析与解读，含纳瓦尔知识学堂的辅助工具',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' },
          },
          {
            '@type': 'ItemList',
            name: '大师吵股核心能力',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: '大师PK', description: '多大师 AI 模拟辩论，多元视角碰撞' },
              { '@type': 'ListItem', position: 2, name: '巴菲特的早餐', description: '新闻事件穿透解读，捕捉投资机会点' },
              { '@type': 'ListItem', position: 3, name: '芒格教你读财报', description: '财报链接/附件上传，深入浅出解读' },
              { '@type': 'ListItem', position: 4, name: '缠中说禅看短线', description: '缠论方法做短线分析评估' },
              { '@type': 'ListItem', position: 5, name: '大师的选股池', description: '预置大师选股池，区间统计与持仓追踪' },
              { '@type': 'ListItem', position: 6, name: '纳瓦尔知识学堂', description: '财务与投资知识点深入浅出讲解，每日投资知识点' },
              { '@type': 'ListItem', position: 7, name: '大师实盘联赛', description: '六位已故历史投机大师用 10 万元虚拟账户按真实 A 股行情交易比赛' },
              { '@type': 'ListItem', position: 8, name: '选股策略大赏', description: '归档知乎高赞选股方法，支持按类型筛选和链接提取' },
            ],
          },
        ],
      };
  return (
    <html lang="zh-CN" suppressHydrationWarning data-compliance-mode={complianceMode ? 'on' : 'off'}>
      <head>
        <meta charSet="utf-8" />
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link rel="icon" type="image/png" href="/favicon.png" sizes="180x180" />
        <link rel="apple-touch-icon" href="/favicon.png" />
        <meta name="theme-color" content="#c9a84c" />
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
    />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');if(t!=='dark'&&t!=='light'&&t!=='white'){t='white';}document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`,
          }}
        />
      </head>
      <body>
        <ComplianceModeProvider enabled={complianceMode} membershipEnabled={membershipEnabled} membershipTestMode={membershipTestMode}>
          <FeatureAccessProvider>
            <SponsorProvider>
              {children}
              <SponsorWidget />
            </SponsorProvider>
          </FeatureAccessProvider>
        </ComplianceModeProvider>
      </body>
    </html>
  )
}
