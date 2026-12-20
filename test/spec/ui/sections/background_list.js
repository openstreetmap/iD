import { select as d3_select } from 'd3-selection';

describe('iD.uiSectionBackgroundList', function () {
    let context, container;

    beforeEach(function () {
        container = d3_select('body').append('div').attr('class', 'id-container');
        context = iD.coreContext().assetPath('../dist/').init();
        context.container(container);
    });

    afterEach(function () {
        container.remove();
    });

    it('does not crash during initialization if custom source is missing', function () {
        const originalFindSource = context.background().findSource;
        context.background().findSource = (id) => {
            if (id === 'custom') return null;
            return originalFindSource(id);
        };

        try {
            expect(() => {
                iD.uiSectionBackgroundList(context);
            }).not.toThrow();
        } finally {
            context.background().findSource = originalFindSource;
        }
    });

    it('customChanged handles missing custom source gracefully', function () {
        const section = iD.uiSectionBackgroundList(context);
        const selection = container.append('div').call(section.render);

        // Find the browse button for the custom layer
        const browseButton = selection.selectAll('.layer-custom button.layer-browse');
        expect(browseButton.size()).toEqual(1);

        // Click it to open the settings modal
        iD.utilTriggerEvent(browseButton, 'click');

        // The modal should now be in the container
        const modal = container.select('.modal');
        expect(modal.size()).toEqual(1);

        // Mock findSource to return null right before we "save"
        const originalFindSource = context.background().findSource;
        context.background().findSource = (id) => {
            if (id === 'custom') return null;
            return originalFindSource(id);
        };

        try {
            // Find and click the "OK" (save) button in the modal
            const okButton = modal.select('.modal-section.buttons .ok-button');
            expect(okButton.size()).toEqual(1);

            expect(() => {
                iD.utilTriggerEvent(okButton, 'click');
            }).not.toThrow();

        } finally {
            context.background().findSource = originalFindSource;
        }
    });

    it('customChanged fallback to "none" handles missing "none" source gracefully', function () {
        const section = iD.uiSectionBackgroundList(context);
        const selection = container.append('div').call(section.render);

        // Find the browse button for the custom layer and click it
        const browseButton = selection.selectAll('.layer-custom button.layer-browse');
        iD.utilTriggerEvent(browseButton, 'click');

        const modal = container.select('.modal');
        expect(modal.size()).toEqual(1);

        // Clear the template field to simulate falling back to 'none'
        modal.select('textarea.field-template').property('value', '');

        // Mock findSource to return null for 'none'
        const originalFindSource = context.background().findSource;
        context.background().findSource = (id) => {
            if (id === 'none') return null;
            return originalFindSource(id);
        };

        try {
            const okButton = modal.select('.modal-section.buttons .ok-button');
            expect(okButton.size()).toEqual(1);

            expect(() => {
                iD.utilTriggerEvent(okButton, 'click');
            }).not.toThrow();
        } finally {
            context.background().findSource = originalFindSource;
        }
    });

    it('reverts radio selection when canceling the custom background modal (#8154)', function () {
        const customSource = context.background().findSource('custom');
        customSource.template('');

        const noneSource = context.background().findSource('none');
        const originalShowsLayer = context.background().showsLayer;
        context.background().showsLayer = (d) => d && d.id === noneSource.id;

        try {
            const section = iD.uiSectionBackgroundList(context);
            const selection = container.append('div').call(section.render);

            const noneRadio = selection.select('input[type="radio"][value="none"]');
            const customRadio = selection.select('input[type="radio"][value="custom"]');
            expect(noneRadio.property('checked')).toBe(true);
            expect(customRadio.property('checked')).toBe(false);

            // Simulate user clicking the custom background radio option
            customRadio.property('checked', true);
            iD.utilTriggerEvent(customRadio, 'change');

            const modal = container.select('.modal');
            expect(modal.size()).toEqual(1);

            // Click Cancel without entering a URL
            const cancelButton = modal.select('.modal-section.buttons .cancel-button');
            expect(cancelButton.size()).toEqual(1);
            iD.utilTriggerEvent(cancelButton, 'click');

            // Radio selection should revert to the active ('none') background
            expect(noneRadio.property('checked')).toBe(true);
            expect(customRadio.property('checked')).toBe(false);
        } finally {
            context.background().showsLayer = originalShowsLayer;
        }
    });

    it('reverts radio selection when closing the custom background modal with the close button (#8154)', function () {
        const customSource = context.background().findSource('custom');
        customSource.template('');

        const noneSource = context.background().findSource('none');
        const originalShowsLayer = context.background().showsLayer;
        context.background().showsLayer = (d) => d && d.id === noneSource.id;

        try {
            const section = iD.uiSectionBackgroundList(context);
            const selection = container.append('div').call(section.render);

            const noneRadio = selection.select('input[type="radio"][value="none"]');
            const customRadio = selection.select('input[type="radio"][value="custom"]');

            customRadio.property('checked', true);
            iD.utilTriggerEvent(customRadio, 'change');

            const closeButton = container.select('.modal button.close');
            expect(closeButton.size()).toEqual(1);
            iD.utilTriggerEvent(closeButton, 'click');

            expect(noneRadio.property('checked')).toBe(true);
            expect(customRadio.property('checked')).toBe(false);
        } finally {
            context.background().showsLayer = originalShowsLayer;
        }
    });
});
