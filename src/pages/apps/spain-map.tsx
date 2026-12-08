import React from 'react';
import Layout from '@theme/Layout';
import SpainMap from '../../components/spain-map/SpainMap';

export default function SpainMapPage() {
  return (
    <Layout title="Mapa de España" description="Alquiler de habitaciones y población migrante por provincia.">
      <SpainMap />
    </Layout>
  );
}
