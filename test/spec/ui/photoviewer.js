import { select as d3_select } from 'd3-selection';
import { t } from '../../../modules/core/localizer';
import { uiPhotoviewer } from '../../../modules/ui/photoviewer';

describe('iD.uiPhotoviewer', function() {
    let originalURL;
    let container;
    let context;
    let flash;
    let ui;
    let open;

    beforeEach(function() {
        originalURL = window.location.href;
        window.history.replaceState(null, '', '/#photo=mapillary/test-photo');
        container = d3_select('body').append('div');
        context = iD.coreContext().assetPath('../dist/').init().container(container);
        flash = vi.fn();
        flash.label = vi.fn(() => flash);
        ui = vi.spyOn(context, 'ui').mockReturnValue({ flash });
        open = vi.spyOn(window, 'open').mockReturnValue(null);

        container.append('div')
            .attr('class', 'photoviewer')
            .call(uiPhotoviewer(context));
    });

    afterEach(function() {
        window.dispatchEvent(new Event('pagehide'));
        window.history.replaceState(null, '', originalURL);
        container.remove();
        open.mockRestore();
        ui.mockRestore();
    });

    it('shows blocked-popup feedback without throwing', function() {
        expect(() => container.select('.open-photo-window').node().click()).not.toThrow();
        expect(open).toHaveBeenCalledTimes(1);
        expect(flash.label).toHaveBeenCalledWith(t('photoviewer.popup_blocked'));
        expect(flash).toHaveBeenCalledTimes(1);
    });
});
