import React from 'react';
import Layout from '@theme/Layout';
import WorldMap from '../../components/world-map/WorldMap';

export default function WorldMapPage() {
  return (
    <Layout title="Mapa del mundo" description="Elige un país para ver su mapa interactivo.">
      <WorldMap />
    </Layout>
  );
}
