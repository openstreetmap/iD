describe('iD.rendererBackgroundSource', function() {
    it('does not error with blank template', function() {
        var source = iD.rendererBackgroundSource({ template: '' });
        expect(source.url([0,1,2])).toEqual('');
    });

    it('supports tms replacement tokens', function() {
        var source = iD.rendererBackgroundSource({
            type: 'tms',
            template: '{z}/{x}/{y}'
        });
        expect(source.url([0,1,2])).toEqual('2/0/1');
    });

    it('supports wms replacement tokens', function() {
        var source = iD.rendererBackgroundSource({
            type: 'wms',
            projection: 'EPSG:3857',
            template: 'SRS={proj}&imageSR={wkid}&bboxSR={wkid}&FORMAT=image/jpeg&WIDTH={width}&HEIGHT={height}&BBOX={bbox}'
        });

        var result = iD.utilStringQs(source.url([0,1,2]));
        expect(result.SRS).toEqual('EPSG:3857');
        expect(result.imageSR).toEqual('3857');
        expect(result.bboxSR).toEqual('3857');
        expect(result.FORMAT).toEqual('image/jpeg');
        expect(result.WIDTH).toEqual('256');
        expect(result.HEIGHT).toEqual('256');

        var bbox = result.BBOX.split(',');
        expect(+bbox[0]).toBeCloseTo(-20037508.34, 3);
        expect(+bbox[1]).toBeCloseTo(0, 3);
        expect(+bbox[2]).toBeCloseTo(-10018754.17, 3);
        expect(+bbox[3]).toBeCloseTo(10018754.17, 3);
    });

    it('supports subdomains', function() {
        var source = iD.rendererBackgroundSource({ template: '{switch:a,b}/{z}/{x}/{y}'});
        expect(source.url([0,1,2])).toEqual('b/2/0/1');
    });

    it('distributes requests between subdomains', function() {
        var source = iD.rendererBackgroundSource({ template: '{switch:a,b}/{z}/{x}/{y}' });
        expect(source.url([0,1,1])).toEqual('b/1/0/1');
        expect(source.url([0,2,1])).toEqual('a/1/0/2');
    });

    it('correctly displays an overlay with no overzoom specified', function() {
        var source = iD.rendererBackgroundSource({ zoomExtent: [6,16] });
        expect(source.validZoom(10)).toBe(true);
        expect(source.validZoom(3)).toBe(false);
        expect(source.validZoom(17)).toBe(true);
    });

    it('correctly displays an overlay with an invalid overzoom', function() {
        var source = iD.rendererBackgroundSource({ zoomExtent: [6,16], overzoom: 'gibberish'});
        expect(source.validZoom(10)).toBe(true);
        expect(source.validZoom(3)).toBe(false);
        expect(source.validZoom(17)).toBe(true);
    });

    it('correctly displays an overlay with overzoom:true', function() {
        var source = iD.rendererBackgroundSource({ zoomExtent: [6,16], overzoom: true});
        expect(source.validZoom(10)).toBe(true);
        expect(source.validZoom(3)).toBe(false);
        expect(source.validZoom(17)).toBe(true);
    });

    it('correctly displays an overlay with overzoom:false', function() {
        var source = iD.rendererBackgroundSource({ zoomExtent: [6,16], overzoom: false});
        expect(source.validZoom(10)).toBe(true);
        expect(source.validZoom(3)).toBe(false);
        expect(source.validZoom(17)).toBe(false);
    });
});

describe('iD.rendererBackgroundSource.Custom', function() {
    describe('#imageryUsed', function() {
        it('returns an imagery_used string', function() {
            var source = iD.rendererBackgroundSource.Custom('http://example.com');
            expect(source.imageryUsed()).toEqual('Custom (http://example.com )');  // note ' )' space
        });
        it('sanitizes `access_token`', function() {
            var source = iD.rendererBackgroundSource.Custom('http://example.com?access_token=MYTOKEN');
            expect(source.imageryUsed()).toEqual('Custom (http://example.com?access_token={apikey} )');
        });
        it('sanitizes `connectId`', function() {
            var source = iD.rendererBackgroundSource.Custom('http://example.com?connectId=MYTOKEN');
            expect(source.imageryUsed()).toEqual('Custom (http://example.com?connectId={apikey} )');
        });
        it('sanitizes `token`', function() {
            var source = iD.rendererBackgroundSource.Custom('http://example.com?token=MYTOKEN');
            expect(source.imageryUsed()).toEqual('Custom (http://example.com?token={apikey} )');
        });
        it('sanitizes `Signature` for CloudFront', function() {
            var source = iD.rendererBackgroundSource.Custom('https://example.com/?Key-Pair-Id=foo&Policy=bar&Signature=baz');
            expect(source.imageryUsed()).toEqual('Custom (https://example.com/?Key-Pair-Id=foo&Policy=bar&Signature={apikey} )');
        });
        it('sanitizes wms path `token`', function() {
            var source = iD.rendererBackgroundSource.Custom('http://example.com/wms/v1/token/MYTOKEN/1.0.0/layer');
            expect(source.imageryUsed()).toEqual('Custom (http://example.com/wms/v1/token/{apikey}/1.0.0/layer )');
        });
        it('sanitizes `key` in the URL path', function() {
            var source = iD.rendererBackgroundSource.Custom('http://example.com/services;key=MYTOKEN/layer');
            expect(source.imageryUsed()).toEqual('Custom (http://example.com/services;key={apikey}/layer )');
        });
    });

    describe('tile size prefix', function() {
        it('defaults to 256 without a prefix', function() {
            var source = iD.rendererBackgroundSource.Custom('http://example.com/{z}/{x}/{y}');
            expect(source.tileSize).toEqual(256);
            expect(source.url([1, 2, 3])).toEqual('http://example.com/3/1/2');
        });
        it('reads tile size from a tms prefix and strips it from the url', function() {
            var source = iD.rendererBackgroundSource.Custom('tms[512]:http://example.com/{z}/{x}/{y}');
            expect(source.tileSize).toEqual(512);
            expect(source.url([1, 2, 3])).toEqual('http://example.com/3/1/2');
            expect(source.template()).toEqual('tms[512]:http://example.com/{z}/{x}/{y}');
        });
        it('uses the tile size for wms image dimensions', function() {
            var source = iD.rendererBackgroundSource.Custom('wms[512]:http://example.com/wms?SERVICE=WMS&WIDTH={width}&HEIGHT={height}');
            expect(source.url([0, 0, 1])).toEqual('http://example.com/wms?SERVICE=WMS&WIDTH=512&HEIGHT=512');
        });
        it('updates tile size when the template changes', function() {
            var source = iD.rendererBackgroundSource.Custom('tms[512]:http://example.com/{z}/{x}/{y}');
            source.template('http://example.com/{z}/{x}/{y}');
            expect(source.tileSize).toEqual(256);
        });
    });

});
