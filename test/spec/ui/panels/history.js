import { select as d3_select } from 'd3-selection';

describe('iD.uiPanelHistory', function () {
    function renderHistory(note, entity) {
        const osm = {
            getNote: () => note,
            noteURL: () => 'https://www.openstreetmap.org/note/1',
            historyURL: () => 'https://www.openstreetmap.org/node/1/history',
            userURL: user => 'https://www.openstreetmap.org/user/' + user
        };
        const context = {
            selectedNoteID: () => note ? note.id : null,
            selectedIDs: () => entity ? [entity.id] : [],
            hasEntity: () => entity,
            entity: () => entity,
            connection: () => osm,
            map: () => ({ on: () => {} }),
            on: () => {}
        };
        const selection = d3_select(document.createElement('div'));
        selection.call(iD.uiPanelHistory(context));
        return selection;
    }

    function noteWithComment(comment) {
        return new iD.osmNote({
            id: 1,
            status: 'open',
            comments: [{ action: 'opened', date: '2026-01-01T12:00:00Z', ...comment }]
        });
    }

    it('shows the localized anonymous label for a note with no author', function () {
        const selection = renderHistory(noteWithComment({}));
        const createdBy = selection.selectAll('li').nodes()[2];
        expect(createdBy.textContent).toContain(iD.t('note.anonymous'));
        expect(createdBy.querySelector('a')).toBeNull();
    });

    it('keeps the named note author and profile link', function () {
        const selection = renderHistory(noteWithComment({ user: 'ExampleMapper', uid: 5 }));
        const createdBy = selection.selectAll('li').nodes()[2];
        expect(createdBy.querySelector('.user-name').textContent).toBe('ExampleMapper');
        expect(createdBy.querySelector('.user-osm-link').getAttribute('href'))
            .toBe('https://www.openstreetmap.org/user/ExampleMapper');
    });

    it('continues to show unknown for a map feature without a user', function () {
        const selection = renderHistory(null, new iD.osmNode({
            id: 'n1', loc: [0, 0], version: 1
        }));
        const editedBy = selection.selectAll('li').nodes()[2];
        expect(editedBy.textContent).toContain(iD.t('info_panels.history.unknown'));
        expect(editedBy.textContent).not.toContain(iD.t('note.anonymous'));
        expect(editedBy.querySelector('a')).toBeNull();
    });
});
