import { throttle } from 'es-toolkit';
import { select as d3_select } from 'd3-selection';

import { t } from '../core/localizer';
import { modeBrowse } from '../modes/browse';
import { svgPointTransform } from './helpers';
import { services } from '../services';
import type { Projection } from '../geo/raw_mercator';
import type { coreContext } from '../core';
import type { Dispatch } from 'd3';
import type { QAItem } from '../osm';
import { getSet } from '../util/class';

type EventMap = {
    change: [];
}

export function svgQA(id: 'osmose' | 'osmi', projection: Projection, context: coreContext, dispatch: Dispatch<object, EventMap>) {
  const throttledRedraw = throttle(() => dispatch.call('change'), 1000);
  const minZoom = id === 'osmi' ? 14 : 12;
  let _layerEnabled = false;
  let _qaService: typeof services[typeof id] | null = null;

  let touchLayer: d3.Selection<SVGGElement> = d3_select(null!);
  let drawLayer: d3.Selection<SVGGElement> = d3_select(null!);
  let layerVisible = false;

  function markerPath(selection: d3.Selection<SVGPolygonElement>, klass: string) {
    selection
      .attr('class', klass)
      .attr('transform', 'translate(-10, -28)')
      .attr('points', '16,3 4,3 1,6 1,17 4,20 7,20 10,27 13,20 16,20 19,17.033 19,6');
  }

  function getService() {
    if (services[id] && !_qaService) {
      _qaService = services[id];
      if (id === 'osmi') {
        services.osmi.on('loaded', throttledRedraw);
        services.osmi.on('error', throttle(() => {
          if (_layerEnabled) context.ui().flash.duration(4000).label(t.append('QA.osmi.load_error'))();
        }, 30000, { edges: ['leading'] }));
      } else {
        services.osmose.on('loaded', throttledRedraw);
      }
    } else if (!services[id] && _qaService) {
      _qaService = null;
    }

    return _qaService;
  }

  // Show the markers
  function editOn() {
    if (!layerVisible) {
      layerVisible = true;
      drawLayer
        .style('display', 'block');
    }
  }

  // Immediately remove the markers and their touch targets
  function editOff() {
    if (layerVisible) {
      if (id === 'osmi') services.osmi?.reset();
      layerVisible = false;
      drawLayer
        .style('display', 'none');
      drawLayer.selectAll('.qaItem.' + id)
        .remove();
      touchLayer.selectAll('.qaItem.' + id)
        .remove();
    }
  }

  // Enable the layer.  This shows the markers and transitions them to visible.
  function layerOn() {
    editOn();

    drawLayer
      .style('opacity', 0)
      .transition()
      .duration(250)
      .style('opacity', 1)
      .on('end interrupt', () => dispatch.call('change'));
  }

  // Disable the layer.  This transitions the layer invisible and then hides the markers.
  function layerOff() {
    throttledRedraw.cancel();
    drawLayer.interrupt();
    touchLayer.selectAll('.qaItem.' + id)
      .remove();

    drawLayer
      .transition()
      .duration(250)
      .style('opacity', 0)
      .on('end interrupt', () => {
        editOff();
        dispatch.call('change');
      });
  }

  // Update the issue markers
  function updateMarkers() {
    if (!layerVisible || !_layerEnabled) return;

    const service = getService();
    const selectedID = context.selectedErrorID();
    const data = (service ? service.getItems(projection) : []);
    const getTransform = svgPointTransform(projection);

    // Draw markers..
    const markers = drawLayer.selectAll<SVGGElement, QAItem>('.qaItem.' + id)
      .data(data, d => d.id);

    // exit
    markers.exit()
      .remove();

    // enter
    const markersEnter = markers.enter()
      .append('g')
        .attr('class', d => `qaItem ${d.service} itemId-${d.id} itemType-${d.itemType}`);

    markersEnter
      .append('polygon')
        .call(markerPath, 'shadow');

    markersEnter
      .append('ellipse')
        .attr('cx', 0)
        .attr('cy', 0)
        .attr('rx', 4.5)
        .attr('ry', 2)
        .attr('class', 'stroke');

    markersEnter
      .append('polygon')
        .attr('fill', d => service!.getColor(d.item))
        .call(markerPath, 'qaItem-fill');

    markersEnter
      .append('use')
        .attr('class', 'icon-annotation')
        .attr('transform', 'translate(-6, -22)')
        .attr('width', '12px')
        .attr('height', '12px')
        .attr('xlink:href', d => d.icon ? '#' + d.icon : '');

    // update
    markers
      .merge(markersEnter)
      .sort(sortY)
        .classed('selected', d => d.id === selectedID)
        .attr('transform', getTransform);

    // Draw targets..
    if (touchLayer.empty()) return;
    const fillClass = context.getDebug('target') ? 'pink' : 'nocolor';

    const targets = touchLayer.selectAll<SVGRectElement, QAItem>('.qaItem.' + id)
      .data(data, d => d.id);

    // exit
    targets.exit()
      .remove();

    // enter/update
    targets.enter()
      .append('rect')
        .attr('width', '20px')
        .attr('height', '30px')
        .attr('x', '-10px')
        .attr('y', '-28px')
      .merge(targets)
      .sort(sortY)
        .attr('class', d => `qaItem ${d.service} target ${fillClass} itemId-${d.id}`)
        .attr('transform', getTransform);

    function sortY(a: QAItem, b: QAItem) {
      return (a.id === selectedID) ? 1
        : (b.id === selectedID) ? -1
        : b.loc[1] - a.loc[1];
    }
  }

  // Draw the QA layer and schedule loading issues and updating markers.
  function drawQA(selection: d3.Selection<SVGGElement>) {
    const service = getService();

    const surface = context.surface();
    if (surface && !surface.empty()) {
      touchLayer = surface.selectAll('.data-layer.touch .layer-touch.markers');
    }

    drawLayer = selection.selectAll<SVGGElement, 0>('.layer-' + id)
      .data(service ? [0] : []);

    drawLayer.exit()
      .remove();

    drawLayer = drawLayer.enter()
      .append('g')
        .attr('class', 'layer-' + id)
        .style('display', _layerEnabled ? 'block' : 'none')
      .merge(drawLayer);

    if (_layerEnabled) {
      if (service && ~~context.map().zoom() >= minZoom) {
        editOn();
        service.loadIssues(projection);
        updateMarkers();
      } else {
        editOff();
      }
    }
  }

  // Toggles the layer on and off
  drawQA.enabled = getSet(drawQA, () => _layerEnabled, val => {
    _layerEnabled = val;
    if (_layerEnabled && id === 'osmi') {
      layerOn();
    } else if (_layerEnabled) {
      // Strings supplied by Osmose fetched before showing layer for first time
      // NOTE: Currently no way to change locale in iD at runtime, would need to re-call this method if that's ever implemented
      // Also, If layer is toggled quickly multiple requests are sent
      services.osmose.loadStrings()
        .then(layerOn)
        .catch(err => {
          console.error(err);
        });
    } else {
      layerOff();
      const selected = context.selectedErrorID();
      if (selected && getService()?.getError(selected)) {
        context.enter(modeBrowse(context));
      }
    }

    dispatch.call('change');
  });

  drawQA.supported = () => !!getService();

  return drawQA;
}
