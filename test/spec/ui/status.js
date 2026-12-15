import { ApiError } from '../../../modules/util/error';
import { messageKeyForError } from '../../../modules/ui/status';

describe('iD.uiStatus', function() {
    it('uses the generic message for errors without an HTTP status', function() {
        expect(messageKeyForError(new TypeError('Failed to fetch')))
            .toEqual('osm_api_status.message.error');
    });

    it('uses the server error message for HTTP 500', function() {
        expect(messageKeyForError(new ApiError('500 Internal Server Error', 500)))
            .toEqual('osm_api_status.message.server_error');
    });

    it('uses the server error message for other HTTP 5xx responses', function() {
        expect(messageKeyForError(new ApiError('502 Bad Gateway', 502)))
            .toEqual('osm_api_status.message.server_error');
    });

    it('uses the service unavailable message for HTTP 503', function() {
        expect(messageKeyForError(new ApiError('503 Service Unavailable', 503)))
            .toEqual('osm_api_status.message.service_unavailable');
    });
});
