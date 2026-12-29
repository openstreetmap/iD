import { select as d3_select } from 'd3-selection';
import { geoExtent } from '../geo';
import { uiToggle } from './toggle';
import { getSet } from '../util/class';


export function uiLasso(context) {
    var group, polygon;

    lasso.coordinates = [];

    function lasso(selection) {
        context.container()
            .classed('lasso', true);

        group = selection
            .append('g')
            .attr('class', 'lasso hide');

        polygon = group
            .append('path')
            .attr('class', 'lasso-path');

        group
            .call(uiToggle(true));
    }


    function draw() {
        if (polygon) {
            polygon.data([lasso.coordinates])
                .attr('d', function(d) { return 'M' + d.join(' L') + ' Z'; });
        }
    }


    lasso.extent = function () {
        return lasso.coordinates.reduce(function(extent, point) {
            return extent.extend(geoExtent(point));
        }, geoExtent());
    };


    lasso.p = getSet(lasso, () => lasso, _ => {
        lasso.coordinates.push(_);
        draw();
    });


    lasso.close = function() {
        if (group) {
            group.call(uiToggle(false, function() {
                d3_select(this).remove();
            }));
        }
        context.container().classed('lasso', false);
    };


    return lasso;
}
