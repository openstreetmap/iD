import type { ValueFn } from 'd3-selection';
import { t } from '../core/localizer';
import { uiPopover } from './popover';
import { getSet } from '../util/class';

type Title = d3.Selector | string;

type TitleFunc<This extends HTMLElement, T> = ValueFn<This, T, Title | null>;
type KeysFunc<This extends HTMLElement, T> = ValueFn<This, T, string[] | null>;

export interface uiTooltip<This extends HTMLElement = HTMLElement, T = unknown> extends uiPopover<This, T> {
    title: GetSet<this, TitleFunc<This, T>>;
    heading: GetSet<this, TitleFunc<This, T>>;
    keys: GetSet<this, KeysFunc<This, T>>;
}

export function uiTooltip<This extends HTMLElement = HTMLElement, T = unknown>(klass = '') {

    const tooltip = uiPopover<This, T>(klass + ' tooltip') as uiTooltip<This, T>;

    tooltip
        .displayType('hover');

    var _title: TitleFunc<This, T> = function() {
        var title = this.getAttribute('data-original-title');
        if (title) {
            return title;
        } else {
            title = this.getAttribute('title');
            this.removeAttribute('title');
            this.setAttribute('data-original-title', title!);
        }
        return title;
    };

    var _heading: TitleFunc<This, T> = () => null;
    var _keys: KeysFunc<This, T> = () => null;

    tooltip.title = getSet(tooltip, () => _title, _ => _title = _);
    tooltip.heading = getSet(tooltip, () => _heading, _ => _heading = _);
    tooltip.keys = getSet(tooltip, () => _keys, _ => _keys = _);

    tooltip.content(function(...args) {
        const heading = _heading.apply(this, args);
        const text = _title.apply(this, args);
        const keys = _keys.apply(this, args);

        const headingCallback = typeof heading === 'function' ? heading : (s: d3.Selection<HTMLDivElement>) => s.text(heading);
        const textCallback = typeof text === 'function' ? text : (s: d3.Selection<HTMLDivElement>) => s.text(text);

        return function(selection) {

            var headingSelect = selection
                .selectAll<HTMLDivElement, Title>('.tooltip-heading')
                .data(heading ? [heading] :[]);

            headingSelect.exit()
                .remove();

            headingSelect.enter()
                .append('div')
                .attr('class', 'tooltip-heading')
                .merge(headingSelect)
                .text('')
                .call(headingCallback);

            var textSelect = selection
                .selectAll<HTMLDivElement, Title>('.tooltip-text')
                .data(text ? [text] :[]);

            textSelect.exit()
                .remove();

            textSelect.enter()
                .append('div')
                .attr('class', 'tooltip-text')
                .attr('dir', 'auto')
                .merge(textSelect)
                .text('')
                .call(textCallback);

            var keyhintWrap = selection
                .selectAll<HTMLDivElement, 0>('.keyhint-wrap')
                .data(keys && keys.length ? [0] : []);

            keyhintWrap.exit()
                .remove();

            var keyhintWrapEnter = keyhintWrap.enter()
                .append('div')
                .attr('class', 'keyhint-wrap');

            keyhintWrapEnter
                .append('span')
                .call(t.append('tooltip_keyhint'));

            keyhintWrap = keyhintWrapEnter.merge(keyhintWrap);

            keyhintWrap.selectAll('kbd.shortcut')
                .data(keys && keys.length ? keys : [])
                .enter()
                .append('kbd')
                .attr('class', 'shortcut')
                .text(function(d) {
                    return d;
                });
        };
    });

    return tooltip;
}
