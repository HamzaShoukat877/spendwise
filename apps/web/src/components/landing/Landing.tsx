import { FAQ, SITE } from './content';
import { SiteHeader } from './SiteHeader';
import { Faq, Features, FinalCta, Hero, HowItWorksSection, OpenSource, Problem, Roles, Showcase, SiteFooter } from './Sections';
import s from './landing.module.css';

/** schema.org data for search engines. Only facts that are true today: free (MIT), web app, the real FAQ. */
function JsonLd() {
  const data = [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: SITE.name,
      url: SITE.url,
      description: SITE.description,
      applicationCategory: 'BusinessApplication',
      applicationSubCategory: 'Expense management',
      operatingSystem: 'Web',
      license: 'https://opensource.org/licenses/MIT',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
      codeRepository: SITE.repoUrl,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ];
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

export function Landing() {
  return (
    <div className={s.page}>
      <a href="#main" className={s.skipLink}>Skip to content</a>
      <SiteHeader />
      <main id="main">
        <Hero />
        <Problem />
        <Features />
        <HowItWorksSection />
        <Roles />
        <Showcase />
        <OpenSource />
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
      <JsonLd />
    </div>
  );
}
