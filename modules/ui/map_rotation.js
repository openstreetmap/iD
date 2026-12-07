import { select as d3_select } from 'd3-selection';

import { t, localizer } from '../core/localizer';
import { svgIcon } from '../svg/icon';
import { uiTooltip } from './tooltip';


export function uiMapRotation(context) {
    const controls = [
        {
            id: 'rotate-counterclockwise',
            icon: 'fas-rotate-left',
            label: 'map_rotation.counterclockwise',
            title: t.append('map_rotation.counterclockwise'),
            action: () => context.map().rotation(context.map().rotation() - 15)
        },
        {
            id: 'rotate-clockwise',
            icon: 'fas-rotate-right',
            label: 'map_rotation.clockwise',
            title: t.append('map_rotation.clockwise'),
            action: () => context.map().rotation(context.map().rotation() + 15)
        },
        {
            id: 'reset-north',
            icon: 'fas-compass',
            label: 'map_rotation.reset',
            title: t.append('map_rotation.reset'),
            action: () => context.map().rotation(0),
            disabled: () => context.map().rotation() === 0
        }
    ];

    return function(selection) {
        const tooltipBehavior = uiTooltip()
            .scrollContainer(context.container().select('.over-map'))
            .placement(localizer.textDirection() === 'rtl' ? 'right' : 'left')
            .title(d => d.title)
            .keys(() => []);

        const buttons = selection.selectAll('button')
            .data(controls)
            .enter()
            .append('button')
            .attr('type', 'button')
            .attr('class', d => d.id)
            .attr('aria-label', d => t(d.label))
            .each(function(d) {
                d3_select(this).call(svgIcon('#' + d.icon, 'light'));
            })
            .call(tooltipBehavior);

        function update() {
            buttons
                .classed('disabled', d => d.disabled && d.disabled())
                .property('disabled', d => d.disabled && d.disabled());
            if (!selection.select('.tooltip.in').empty()) {
                selection.call(tooltipBehavior.updateContent);
            }
        }

        buttons.on('click.mapRotation', (event, d) => {
            if (d.disabled && d.disabled()) return;
            event.preventDefault();
            d.action();
        });

        context.map().on('move.uiMapRotation', update);
        update();
    };
}
