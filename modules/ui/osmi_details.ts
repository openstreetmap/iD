import { t } from '../core/localizer';
import { modeBrowse } from '../modes/browse';
import { svgIcon } from '../svg/icon';
import { getSet } from '../util/class';
import type { coreContext } from '../core';
import type { QAItem } from '../osm';

export function uiOsmiDetails(context: coreContext) {
  let issue: QAItem;

  function details(selection: d3.Selection) {
    const header = selection.append('div').attr('class', 'header fillL');
    header.append('button')
      .attr('class', 'close')
      .attr('title', t('icons.close'))
      .on('click', () => context.enter(modeBrowse(context)))
      .call(svgIcon('#iD-icon-close'));
    header.append('h2').call(t.append('map_data.layers.osmi.title'));

    const body = selection.append('div').attr('class', 'body')
      .append('div').attr('class', 'modal-section qa-editor');
    body.append('p').call(t.append('QA.osmi.' + issue.itemType));

    const way = issue.elems![0].slice(1);
    const [lon, lat] = issue.loc;
    body.append('p').append('a')
      .attr('target', '_blank')
      .attr('rel', 'noopener noreferrer')
      .attr('href', 'https://www.openstreetmap.org/way/' + way)
      .call(t.append('QA.osmi.way', { id: way }));
    body.append('p').append('a')
      .attr('target', '_blank')
      .attr('rel', 'noopener noreferrer')
      .attr('href', `https://tools.geofabrik.de/osmivector#18/${lat}/${lon}`)
      .call(t.append('QA.osmi.source'));
  }

  details.error = getSet(details, () => issue, val => issue = val);
  return details;
}
