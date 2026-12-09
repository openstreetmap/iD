import { setTimeout } from 'node:timers/promises';
import { select as d3_select } from 'd3-selection';

describe('iD.uiFieldLocalized', function() {
    var context, selection, field;

    beforeEach(() => {
        iD.fileFetcher.cache().languages = {
          de: { nativeName: 'Deutsch' },
          en: { nativeName: 'English' }
        };
        iD.fileFetcher.cache().territory_languages = {};
    });

    afterEach(() => {
        delete iD.fileFetcher.cache().languages;
        delete iD.fileFetcher.cache().territory_languages;
    });

    beforeEach(function() {
        context = iD.coreContext().assetPath('../dist/').init();
        selection = d3_select(document.createElement('div'));
        field = iD.presetField('name', { key: 'name', type: 'localized' });
        field.locked = function() { return false; };
    });


    it('adds a blank set of fields when the + button is clicked', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        selection.selectAll('.localized-add').node().dispatchEvent(new MouseEvent('click'));
        expect(selection.selectAll('.localized-lang').nodes().length).toEqual(1);
        expect(selection.selectAll('.localized-value').nodes().length).toEqual(1);
    });

    it('doesn\'t create a tag when the value is empty', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        selection.selectAll('.localized-add').node().dispatchEvent(new MouseEvent('click'));

        localized.on('change', function(tags) {
            expect(tags).toEqual({});
        });

        iD.utilGetSetValue(selection.selectAll('.localized-lang'), 'Deutsch');
        selection.selectAll('.localized-lang').node().dispatchEvent(new Event('change'));
        selection.selectAll('.localized-lang').node().dispatchEvent(new Event('blur'));
    });

    it('doesn\'t create a tag when the name is empty', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        selection.selectAll('.localized-add').node().dispatchEvent(new MouseEvent('click'));

        localized.on('change', function(tags) {
            expect(tags).toEqual({});
        });

        iD.utilGetSetValue(selection.selectAll('.localized-value'), 'Value');
        selection.selectAll('.localized-value').node().dispatchEvent(new Event('change'));
        selection.selectAll('.localized-value').node().dispatchEvent(new Event('blur'));
    });

    it('creates a tag after setting language then value', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        selection.selectAll('.localized-add').node().dispatchEvent(new MouseEvent('click'));

        iD.utilGetSetValue(selection.selectAll('.localized-lang'), 'Deutsch');
        selection.selectAll('.localized-lang').node().dispatchEvent(new Event('change'));

        localized.on('change', function(tags) {
            expect(tags).toEqual({'name:de': 'Value'});
        });

        iD.utilGetSetValue(selection.selectAll('.localized-value'), 'Value');
        selection.selectAll('.localized-value').node().dispatchEvent(new Event('change'));
    });

    it('creates a tag after setting value then language', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        selection.selectAll('.localized-add').node().dispatchEvent(new MouseEvent('click'));

        iD.utilGetSetValue(selection.selectAll('.localized-value'), 'Value');
        selection.selectAll('.localized-value').node().dispatchEvent(new Event('change'));

        localized.on('change', function(tags) {
            expect(tags).toEqual({'name:de': 'Value'});
        });

        iD.utilGetSetValue(selection.selectAll('.localized-lang'), 'Deutsch');
        selection.selectAll('.localized-lang').node().dispatchEvent(new Event('change'));
    });

    it('changes an existing language', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        localized.tags({'name:de': 'Value'});

        localized.on('change', function(tags) {
            expect(tags).toEqual({
                'name:de': undefined,
                'name:en': 'Value'});
        });

        iD.utilGetSetValue(selection.selectAll('.localized-lang'), 'English');
        selection.selectAll('.localized-lang').node().dispatchEvent(new Event('change'));
    });

    it('ignores similar keys like `old_name`', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        localized.tags({'old_name:de': 'Value'});

        expect(selection.selectAll('.localized-lang').empty()).toBeTruthy();
        expect(selection.selectAll('.localized-value').empty()).toBeTruthy();
    });

    it('removes the tag when the language is emptied', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        localized.tags({'name:de': 'Value'});

        localized.on('change', function(tags) {
            expect(tags).toEqual({'name:de': undefined});
        });

        iD.utilGetSetValue(selection.selectAll('.localized-lang'), '');
        selection.selectAll('.localized-lang').node().dispatchEvent(new Event('change'));
    });

    it('removes the tag when the value is emptied', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        localized.tags({'name:de': 'Value'});

        localized.on('change', function(tags) {
            expect(tags).toEqual({'name:de': undefined});
        });

        iD.utilGetSetValue(selection.selectAll('.localized-value'), '');
        selection.selectAll('.localized-value').node().dispatchEvent(new Event('change'));
    });

    it('has a lang attribute on an existing multilingual name field', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        localized.tags({'name:de': 'Value'});
        await setTimeout(20);
        selection.call(localized);
        expect(selection.selectAll('.localized-value').attr('lang')).toEqual('de');
    });

    it('preserves per-entity values when changing language on a multiselection', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        localized.tags({'name:de': ['Wert 1', 'Wert 2']});

        var changeHandler;
        localized.on('change', function(tags) {
            changeHandler = tags;
        });

        iD.utilGetSetValue(selection.selectAll('.localized-lang'), 'English');
        selection.selectAll('.localized-lang').node().dispatchEvent(new Event('change'));

        expect(typeof changeHandler).toEqual('function');
        expect(changeHandler({'name:de': 'Wert 1'})).toEqual({'name:en': 'Wert 1'});
        expect(changeHandler({'name:de': 'Wert 2'})).toEqual({'name:en': 'Wert 2'});
        expect(changeHandler({'name': 'Other'})).toEqual({'name': 'Other'});
    });

    it('removes the tag on a multiselection when the language is emptied', async () => {
        var localized = iD.uiFieldLocalized(field, context);
        await setTimeout(20);
        selection.call(localized);
        localized.tags({'name:de': ['Wert 1', 'Wert 2']});

        localized.on('change', function(tags) {
            expect(tags).toEqual({'name:de': undefined});
        });

        iD.utilGetSetValue(selection.selectAll('.localized-lang'), '');
        selection.selectAll('.localized-lang').node().dispatchEvent(new Event('change'));
    });
});
