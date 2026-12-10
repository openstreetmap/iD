import { select as d3_select, type ValueFn } from 'd3-selection';
import { getSet } from '../util/class';

var _popoverID = 0;

export type Placement = 'top' | 'bottom' | 'left' | 'right';
export type Alignment = 'leading' | 'center' | 'trailing';
export type DisplayType = 'hover' | 'clickFocus' | '';

export interface uiPopover<This extends HTMLElement = HTMLElement, T = unknown> {
    (selection: d3.Selection<This>): void;
    displayType: GetSet<this, DisplayType>;
    hasArrow: GetSet<this, boolean>;
    placement: GetSet<this, Placement>;
    alignment: GetSet<this, Alignment>;
    scrollContainer: GetSet<this, d3.Selection<HTMLElement>>;
    content: GetSet<this, ValueFn<This, T, d3.Selector> | undefined>;
    isShown(): boolean;
    show(): void;
    updateContent(): void;
    hide(): void;
    toggle(): void;
    destroy(selection: d3.Selection<This>, selector?: string): void;
    destroyAny(selection: d3.Selection<This>): void;
}

export function uiPopover<This extends HTMLElement = HTMLElement, T = unknown>(klass: string) {
    var _id = _popoverID++;
    var _anchorSelection: d3.Selection<This> = d3_select(null!);

    const popover: uiPopover<This, T> = function(selection) {
        _anchorSelection = selection;
        selection.each(setup);
    };
    var _animation = false;
    var _placement: Placement = 'top';
    var _alignment: Alignment = 'center';
    var _scrollContainer: d3.Selection<HTMLElement> = d3_select(null!);
    var _content: ValueFn<This, T, d3.Selector> | undefined;
    var _displayType: DisplayType = '';
    var _hasArrow = true;

    // use pointer events on supported platforms; fallback to mouse events
    var _pointerPrefix = 'PointerEvent' in window ? 'pointer' : 'mouse';

    popover.displayType = getSet(popover, () => _displayType, _ => _displayType = _);
    popover.hasArrow = getSet(popover, () => _hasArrow, _ => _hasArrow = _);
    popover.placement = getSet(popover, () => _placement, _ => _placement = _);
    popover.alignment = getSet(popover, () => _alignment, _ => _alignment = _);
    popover.scrollContainer = getSet(popover, () => _scrollContainer, _ => _scrollContainer = _);
    popover.content = getSet(popover, () => _content, _ => _content = _);

    popover.isShown = function() {
        var popoverSelection = _anchorSelection.select('.popover-' + _id);
        return !popoverSelection.empty() && popoverSelection.classed('in');
    };

    popover.show = function() {
        _anchorSelection.each(show);
    };

    popover.updateContent = function() {
        _anchorSelection.each(updateContent);
    };

    popover.hide = function() {
        _anchorSelection.each(hide);
    };

    popover.toggle = function() {
        _anchorSelection.each(toggle);
    };

    popover.destroy = function(selection, selector) {
        // by default, just destroy the current popover
        selector = selector || '.popover-' + _id;

        selection
            .on(_pointerPrefix + 'enter.popover', null)
            .on(_pointerPrefix + 'leave.popover', null)
            .on(_pointerPrefix + 'up.popover', null)
            .on(_pointerPrefix + 'down.popover', null)
            .on('focus.popover', null)
            .on('blur.popover', null)
            .on('click.popover', null)
            .attr('title', function() {
                return this.getAttribute('data-original-title') || this.getAttribute('title');
            })
            .attr('data-original-title', null)
            .selectAll(selector)
            .remove();
    };


    popover.destroyAny = function(selection) {
        selection.call(popover.destroy, '.popover');
    };

    function setup(this: This) {
        var anchor = d3_select<This, T>(this);
        var animate = _animation;
        var popoverSelection = anchor.selectAll<HTMLDivElement, 0>('.popover-' + _id)
            .data([0]);


        var enter = popoverSelection.enter()
            .append('div')
            .attr('class', 'popover popover-' + _id + ' ' + (klass ? klass : ''))
            .classed('arrowed', _hasArrow);

        enter
            .append('div')
            .attr('class', 'popover-arrow');

        enter
            .append('div')
            .attr('class', 'popover-inner');

        popoverSelection = enter
            .merge(popoverSelection);

        if (animate) {
            popoverSelection.classed('fade', true);
        }

        var display = _displayType;

        if (display === 'hover') {
            var _lastNonMouseEnterTime: number;
            anchor.on(_pointerPrefix + 'enter.popover', function(d3_event: PointerEvent | MouseEvent) {

                if ('pointerType' in d3_event && d3_event.pointerType) {
                    if (d3_event.pointerType !== 'mouse') {
                        _lastNonMouseEnterTime = d3_event.timeStamp;
                        // only allow hover behavior for mouse input
                        return;
                    } else if (_lastNonMouseEnterTime &&
                        d3_event.timeStamp - _lastNonMouseEnterTime < 1500) {
                        // HACK: iOS 13.4 sends an erroneous `mouse` type pointerenter
                        // event for non-mouse interactions right after sending
                        // the correct type pointerenter event. Workaround by discarding
                        // any mouse event that occurs immediately after a non-mouse event.
                        return;
                    }
                }

                // don't show if buttons are pressed, e.g. during click and drag of map
                if (d3_event.buttons !== 0) return;

                show.apply(this);
            })
            .on(_pointerPrefix + 'leave.popover', function() {
                hide.apply(this);
            })
            // show on focus too for better keyboard navigation support
            .on('focus.popover', function() {
                show.apply(this);
            })
            .on('blur.popover', function() {
                hide.apply(this);
            });

        } else if (display === 'clickFocus') {
            anchor
                .on(_pointerPrefix + 'down.popover', function(d3_event) {
                    d3_event.preventDefault();
                    d3_event.stopPropagation();
                })
                .on(_pointerPrefix + 'up.popover', function(d3_event) {
                    d3_event.preventDefault();
                    d3_event.stopPropagation();
                })
                .on('click.popover', toggle);

            popoverSelection
                // This attribute lets the popover take focus
                .attr('tabindex', 0)
                .on('blur.popover', function() {
                    anchor.each(function() {
                        hide.apply(this);
                    });
                });
        }
    }


    function show(this: This) {
        var anchor = d3_select<This, T>(this);
        var popoverSelection = anchor.selectAll<HTMLElement, 0>('.popover-' + _id);

        if (popoverSelection.empty()) {
            // popover was removed somehow, put it back
            anchor.call(popover.destroy);
            anchor.each(setup);
            popoverSelection = anchor.selectAll('.popover-' + _id);
        }

        popoverSelection.classed('in', true);

        var displayType = _displayType;
        if (displayType === 'clickFocus') {
            anchor.classed('active', true);
            popoverSelection.node()!.focus();
        }

        anchor.each(updateContent);
    }

    function updateContent(this: This, ...args: Parameters<ValueFn<This, T, void>>) {
        var anchor = d3_select(this);

        if (_content) {
            anchor.selectAll<HTMLElement, 0>('.popover-' + _id + ' > .popover-inner')
                .call(_content.apply(this, args));
        }

        updatePosition.apply(this);
        // hack: update multiple times to fix instances where the absolute offset is
        // set before the dynamic popover size is calculated by the browser
        updatePosition.apply(this);
        updatePosition.apply(this);
    }


    function updatePosition(this: This) {

        var anchor = d3_select(this);
        var popoverSelection = anchor.selectAll<HTMLElement, 0>('.popover-' + _id);

        var scrollContainer = _scrollContainer;
        var scrollNode = scrollContainer && !scrollContainer.empty() && scrollContainer.node();
        var scrollLeft = scrollNode ? scrollNode.scrollLeft : 0;
        var scrollTop = scrollNode ? scrollNode.scrollTop : 0;

        var placement = _placement;
        popoverSelection
            .classed('left', false)
            .classed('right', false)
            .classed('top', false)
            .classed('bottom', false)
            .classed(placement, true);

        var alignment = _alignment;
        var alignFactor = 0.5;
        if (alignment === 'leading') {
            alignFactor = 0;
        } else if (alignment === 'trailing') {
            alignFactor = 1;
        }
        var anchorFrame = getFrame(anchor.node()!);
        var popoverFrame = getFrame(popoverSelection.node()!);
        var position;

        switch (placement) {
            case 'top':
            position = {
                x: anchorFrame.x + (anchorFrame.w - popoverFrame.w) * alignFactor,
                y: anchorFrame.y - popoverFrame.h
            };
            break;
            case 'bottom':
            position = {
                x: anchorFrame.x + (anchorFrame.w - popoverFrame.w) * alignFactor,
                y: anchorFrame.y + anchorFrame.h
            };
            break;
            case 'left':
            position = {
                x: anchorFrame.x - popoverFrame.w,
                y: anchorFrame.y + (anchorFrame.h - popoverFrame.h) * alignFactor
            };
            break;
            case 'right':
            position = {
                x: anchorFrame.x + anchorFrame.w,
                y: anchorFrame.y + (anchorFrame.h - popoverFrame.h) * alignFactor
            };
            break;
        }

        if (position) {
            if (scrollNode) {
                const MIN_MARGIN = 10;
                const popoverRect = popoverSelection.node()!.getBoundingClientRect();
                const scrollNodeRect = scrollNode.getBoundingClientRect();
                const arrow = anchor.selectAll('.popover-' + _id + ' > .popover-arrow');

                if (placement === 'top' || placement === 'bottom') {
                    const initialPosX = position.x;
                    if (popoverRect.right > scrollNodeRect.right - MIN_MARGIN) {
                        position.x -= popoverRect.right - (scrollNodeRect.right - MIN_MARGIN);
                    } else if (popoverRect.left < scrollNodeRect.left) {
                        position.x += (scrollNodeRect.left + MIN_MARGIN) - popoverRect.left;
                    }
                    // keep the arrow centered on the button, or as close as possible
                    const arrowPosX = Math.min(Math.max(popoverFrame.w / 2 - (position.x - initialPosX), MIN_MARGIN), popoverFrame.w - MIN_MARGIN);
                    arrow.style('left', ~~arrowPosX + 'px');

                } else if (placement === 'left' || placement === 'right') {
                    const initialPosY = position.y;
                    if (popoverRect.bottom > scrollNodeRect.bottom - MIN_MARGIN) {
                        position.y -= popoverRect.bottom - (scrollNodeRect.bottom - MIN_MARGIN);
                    } else if (popoverRect.top < scrollNodeRect.top + MIN_MARGIN) {
                        position.y += (scrollNodeRect.top + MIN_MARGIN) - popoverRect.top;
                    }
                    // keep the arrow centered on the button, or as close as possible
                    const arrowPosY = Math.min(Math.max(popoverFrame.h / 2 - (position.y - initialPosY), MIN_MARGIN), popoverFrame.h - MIN_MARGIN);
                    arrow.style('top', ~~arrowPosY + 'px');
                }
            }

            popoverSelection
                .style('left', ~~position.x + 'px')
                .style('top', ~~position.y + 'px');
        } else {
            popoverSelection
                .style('left', null)
                .style('top', null);
        }

        function getFrame(node: HTMLElement) {
            var positionStyle = d3_select(node).style('position');
            if (positionStyle === 'absolute' || positionStyle === 'static') {
                return {
                    x: node.offsetLeft - scrollLeft,
                    y: node.offsetTop - scrollTop,
                    w: node.offsetWidth,
                    h: node.offsetHeight
                };
            } else {
                return {
                    x: 0,
                    y: 0,
                    w: node.offsetWidth,
                    h: node.offsetHeight
                };
            }
        }
    }


    function hide(this: This) {
        var anchor = d3_select(this);
        if (_displayType === 'clickFocus') {
            anchor.classed('active', false);
        }
        anchor.selectAll('.popover-' + _id).classed('in', false);
    }


    function toggle(this: This) {
        if (d3_select(this).select('.popover-' + _id).classed('in')) {
            hide.apply(this);
        } else {
            show.apply(this);
        }
    }


    return popover;
}
