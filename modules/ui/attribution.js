import { debounce, throttle } from 'es-toolkit';
import { select as d3_select } from 'd3-selection';
import { t } from '../core/localizer';


export function uiAttribution(context) {
  let _selection = d3_select(null);
  let vintageRequest;

  function showVintage(years) {
    _selection.selectAll('.base-layer-attribution .attribution')
      .selectAll('.attribution-vintage')
      .data(years ? [years] : [])
      .join('span')
      .attr('class', 'attribution-text attribution-vintage')
      .text(d => t('background.imagery_vintage', { years: d }));
  }

  const fetchVintage = debounce((request) => {
    const { source, tile } = request;
    source.getMetadata(context.map().center(), tile, (err, metadata) => {
      if (!err && vintageRequest === request) {
        showVintage(metadata?.vintage?.years);
      }
    });
  }, 400);

  function updateVintage() {
    const source = context.background().baseLayerSource();
    const image = context.container().select('.layer-background img.tile-center');
    const tile = image.empty() ? null : image.datum();

    if (tile && tile.source === source) {
      if (vintageRequest?.source === source && vintageRequest.tile.url === tile.url) return;
      vintageRequest = { source, tile };
      fetchVintage(vintageRequest);
    } else {
      vintageRequest = undefined;
      fetchVintage.cancel();
    }
    showVintage();
  }


  function render(selection, data, klass) {
    let div = selection.selectAll(`.${klass}`)
      .data([0]);

    div = div.enter()
      .append('div')
      .attr('class', klass)
      .merge(div);


    let attributions = div.selectAll('.attribution')
      .data(data, d => d.id);

    attributions.exit()
      .remove();

    attributions = attributions.enter()
      .append('span')
      .attr('class', 'attribution')
      .each((d, i, nodes) => {
        let attribution = d3_select(nodes[i]);

        if (d.terms_url) {
          attribution = attribution
            .append('a')
            .attr('href', d.terms_url)
            .attr('target', '_blank');
        }

        const sourceID = d.id.replace(/\./g, '<TX_DOT>');
        const terms_text = t(`imagery.${sourceID}.attribution.text`,
          { default: d.terms_text || (d.terms_url && d.name()) }
        );

        if (d.icon) {
          attribution
            .append('img')
            .attr('class', 'source-image')
            .attr('src', d.icon);
        }

        attribution
          .append('span')
          .attr('class', 'attribution-text')
          .text(terms_text);
      })
      .merge(attributions);


    let copyright = attributions.selectAll('.copyright-notice')
      .data(d => {
        let notice = d.copyrightNotices(context.map().zoom(), context.map().extent());
        return notice ? [notice] : [];
      });

    copyright.exit()
      .remove();

    copyright = copyright.enter()
      .append('span')
      .attr('class', 'copyright-notice')
      .merge(copyright);

    copyright
      .text(String);
  }


  function update() {
    let baselayer = context.background().baseLayerSource();
    _selection
      .call(render, (baselayer ? [baselayer] : []), 'base-layer-attribution');

    const z = context.map().zoom();
    let overlays = context.background().overlayLayerSources() || [];
    _selection
      .call(render, overlays.filter(s => s.validZoom(z)), 'overlay-layer-attribution');
  }


  return function(selection) {
    _selection = selection;

    context.background()
      .on('change.attribution', () => {
        update();
        updateVintage();
      });

    context.map()
      .on('move.attribution', throttle(update, 400, { edges: ['trailing'] }))
      .on('drawn.attribution', updateVintage);

    update();
    updateVintage();
  };
}
