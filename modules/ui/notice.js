import { debounce } from 'es-toolkit';

import { t } from '../core/localizer';
import { geoExtent, geoSphericalDistance } from '../geo';
import { modeSave } from '../modes';
import { svgIcon } from '../svg/index';


const FAR_FROM_EDITS_METERS = 100_000; // 100 km


export function uiNotice(context) {

    return function(selection) {
        var dismissed = false;

        var div = selection
            .append('div')
            .attr('class', 'notice');

        var button = div
            .append('button')
            .attr('class', 'zoom-to notice-btn fillD')
            .on('click', function() {
                context.map().zoomEase(context.minEditableZoom());
            })
            .on('wheel', function(d3_event) {   // let wheel events pass through #4482
                var e2 = new WheelEvent(d3_event.type, d3_event);
                context.surface().node().dispatchEvent(e2);
            });

        button
            .call(svgIcon('#iD-icon-plus', 'pre-text'))
            .append('span')
            .attr('class', 'label')
            .call(t.append('zoom_in_edit'));

        var farEditsWrap = div
            .append('div')
            .attr('class', 'far-edits-notice fillD')
            .style('display', 'none');

        var farEditsButton = farEditsWrap
            .append('button')
            .attr('class', 'far-edits-save')
            .on('click', function() {
                if (!context.inIntro() && context.history().hasChanges()) {
                    context.enter(modeSave(context));
                }
            })
            .on('wheel', function(d3_event) {
                var e2 = new WheelEvent(d3_event.type, d3_event);
                context.surface().node().dispatchEvent(e2);
            });

        farEditsButton
            .call(svgIcon('#iD-icon-alert', 'pre-text'))
            .append('span')
            .attr('class', 'label')
            .call(t.append('far_from_edits'));

        farEditsWrap
            .append('button')
            .attr('class', 'far-edits-dismiss')
            .attr('title', t('icons.close'))
            .on('click', function(d3_event) {
                d3_event.stopPropagation();
                dismissed = true;
                update();
            })
            .call(svgIcon('#iD-icon-close'));


        function getEditsExtent() {
            var history = context.history();
            if (!history.hasChanges()) return null;

            var graph = context.graph();
            var base = history.base();
            var extent = geoExtent();
            var hasExtent = false;

            history.difference().summary().forEach(function(entry) {
                var entity = entry.entity;
                var entityExtent = entry.changeType === 'deleted'
                    ? entity.extent(base)
                    : entity.extent(graph);
                if (entityExtent) {
                    extent = extent.extend(entityExtent);
                    hasExtent = true;
                }
            });

            return hasExtent ? extent : null;
        }

        function isFarFromEdits() {
            if (context.inIntro()) return false;
            var extent = getEditsExtent();
            if (!extent) return false;
            var center = context.map().center();
            if (extent.contains(center)) return false;
            return geoSphericalDistance(center, extent.center()) > FAR_FROM_EDITS_METERS;
        }

        function update() {
            var canEdit = context.map().zoom() >= context.minEditableZoom();
            button.style('display', canEdit ? 'none' : 'inline-block');

            var showFar = canEdit && !dismissed && isFarFromEdits();
            farEditsWrap.style('display', showFar ? 'inline-flex' : 'none');
            div.style('display', (!canEdit || showFar) ? 'block' : 'none');
        }

        context.map()
            .on('move.notice', debounce(update, 500));

        context.history()
            .on('change.notice', debounce(function() {
                if (!context.history().hasChanges()) {
                    dismissed = false;
                }
                update();
            }, 200));

        update();
    };
}
