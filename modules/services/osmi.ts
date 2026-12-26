import { VectorTile } from '@mapbox/vector-tile';
import { dispatch as d3_dispatch } from 'd3-dispatch';
import { PbfReader } from 'pbf';

import { QAItem } from '../osm/qa_item';
import { utilTiler } from '../util/tiler';
import type { Projection } from '../geo/raw_mercator';
import type { Tile } from '../util/tiler';

const sources = ['geometry_self_intersection_points', 'geometry_duplicate_node_in_way_node'];
const dispatch = d3_dispatch('loaded', 'error');

// Keep tile requests bounded at editing zooms.
const tiler = utilTiler().zoomExtent([12, 12]);

interface IssueTile {
  controller: AbortController;
  items?: QAItem[];
  retryAfter?: number;
}

class OsmInspector {
  title = 'osmi';
  on = dispatch.on.bind(dispatch);

  private tiles = new Map<string, IssueTile>();
  private issues = new Map<string, QAItem>();

  init() {
    this.reset();
  }

  reset() {
    for (const tile of this.tiles.values()) tile.controller.abort();
    this.tiles.clear();
    this.issues.clear();
  }

  getColor(item: number) {
    return item === 0 ? '#d95f02' : '#7570b3';
  }

  getIcon() {
    return 'iD-icon-alert';
  }

  getError(id: string) {
    return this.issues.get(id);
  }

  getItems(projection: Projection) {
    const [[left, top], [right, bottom]] = projection.clipExtent();
    return Array.from(this.issues.values()).filter(issue => {
      const [x, y] = projection(issue.loc);
      return x >= left && x <= right && y >= top && y <= bottom;
    });
  }

  loadIssues(projection: Projection) {
    const wanted = new Set<string>();
    this.issues.clear();
    for (const tile of tiler.getTiles(projection)) {
      const [x, y, z] = tile.xyz;
      for (const source of sources) {
        const key = `${source}/${z}/${x}/${y}`;
        wanted.add(key);
        const entry = this.tiles.get(key);
        if (!entry || (entry.retryAfter && Date.now() >= entry.retryAfter)) {
          this.loadTile(key, tile, source);
        } else if (entry.items) {
          for (const issue of entry.items) this.issues.set(issue.id, issue);
        }
      }
    }

    for (const [key, entry] of this.tiles) {
      if (wanted.has(key)) continue;
      entry.controller.abort();
      this.tiles.delete(key);
    }
  }

  private async loadTile(key: string, tile: Tile, source: string) {
    const entry: IssueTile = { controller: new AbortController() };
    this.tiles.set(key, entry);
    const signal = entry.controller.signal;
    try {
      const response = await fetch('https://tools.geofabrik.de/osmivector/' + key, {
        signal, credentials: 'omit'
      });
      if (!response.ok) throw new Error(response.statusText);
      const data = await response.arrayBuffer();
      if (signal.aborted) return;
      entry.items = data.byteLength ? this.parseTile(data, tile, source) : [];
    } catch {
      if (!signal.aborted) {
        entry.retryAfter = Date.now() + 30000;
        dispatch.call('error');
      }
      return;
    }
    if (entry.items.length) dispatch.call('loaded');
  }

  private parseTile(data: ArrayBuffer, tile: Tile, source: string) {
    const layer = new VectorTile(new PbfReader(data)).layers[source];
    const items: QAItem[] = [];
    if (!layer) return items;
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i);
      const { way_id, ogc_fid } = feature.properties;
      if (feature.type !== 1 || !Number.isSafeInteger(Number(way_id)) || Number(way_id) <= 0) continue;
      if (!/^\d+$/.test(String(ogc_fid))) continue;

      const geometry = feature.toGeoJSON(...tile.xyz).geometry;
      if (geometry.type !== 'Point') continue;
      const [lon, lat] = geometry.coordinates;
      const id = source + '-' + ogc_fid;
      items.push(new QAItem([lon, lat], this, source, id, {
        item: sources.indexOf(source),
        elems: [`w${Number(way_id)}`]
      }));
    }
    return items;
  }
}

export default new OsmInspector();
