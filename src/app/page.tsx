import React from 'react';
import HomepageClient from './components/HomepageClient';
import {
  getFeaturedCoursesSchema,
  getProductPricingSchema,
  getHomepageFAQSchema,
} from '@/lib/seo/structuredData';

export default function HomePage() {
  const schemas = [
    getFeaturedCoursesSchema(),
    getProductPricingSchema(),
    // getTestimonialsReviewsSchema() is not published: its named five-star
    // reviews have no record of the students or their consent (owner decision
    // for /results, 2 Dec 2026, applies here too). Re-add once confirmed.
    getHomepageFAQSchema(),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schemas),
        }}
      />
      <HomepageClient />
    </>
  );
}