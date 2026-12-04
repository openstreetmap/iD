import { fn } from '@vitest/spy';
import fetchMock from 'fetch-mock';
import { select as d3_select } from 'd3-selection';

describe('iD.serviceWikidata', function() {
    var wikidata;
    var originalLanguagesToQuery;
    var originalLanguageCode;
 
    beforeEach(() => {
        iD.services.wikidata = iD.serviceWikidata;
        fetchMock.reset();
    });

    afterEach(() => {
        if (originalLanguagesToQuery) {
            wikidata.languagesToQuery = originalLanguagesToQuery;
            originalLanguagesToQuery = undefined;
        }
        if (originalLanguageCode) {
            iD.localizer.languageCode = originalLanguageCode;
            originalLanguageCode = undefined;
        }

        delete iD.services.wikidata;
        fetchMock.reset();
    });

    afterEach(() => {
        delete iD.services.wikidata;
        fetchMock.reset();
    });

    beforeEach(async function() {
        wikidata = iD.services.wikidata;
        wikidata.reset();
        await iD.localizer.ensureLoaded();
    });

    it('returns search results', async function() {
        const callback = fn();

        const response = {
            search: [
                {
                    id: 'Q42',
                    title: 'Q42',
                    label: 'Douglas Adams',
                    description: 'English writer'
                }
            ]
        };

        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbsearchentities'), {
            body: response,
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });

        await new Promise(resolve => {
            wikidata.itemsForSearchQuery('Douglas Adams', (...args) => {
                callback(...args);
                resolve();
            });
        });
        
        const calls = fetchMock.calls();
        expect(calls).toHaveLength(1);

        const url = new URL(calls[0][0]);
        const params = url.searchParams;

        expect(params.get('action')).toEqual('wbsearchentities');
        expect(params.get('format')).toEqual('json');
        expect(params.get('formatversion')).toEqual('2');
        expect(params.get('search')).toEqual('Douglas Adams');
        expect(params.get('type')).toEqual('item');
        expect(params.get('limit')).toEqual('10');
        expect(params.get('origin')).toEqual('*');

        expect(callback).toHaveBeenCalledWith(null, response.search);
    });

    it('retries search with the base language when the regional language is unsupported', async function() {
    const callback = fn();

    originalLanguagesToQuery = wikidata.languagesToQuery;
    wikidata.languagesToQuery = () => ['zh-cn'];
    const errorResponse = {
        error: {
            code: 'badvalue',
            info: 'Invalid language code: zh-cn'
            }
        };

    const successResponse = {
        search: [
            {
                id: 'Q42',
                title: 'Q42',
                label: 'Douglas Adams',
                description: 'English writer'
            }
        ]
    };

    let requestCount = 0;
    fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbsearchentities'), () => {
        requestCount++;

        return requestCount === 1 ? errorResponse : successResponse;
    });

    await new Promise(resolve => {
        wikidata.itemsForSearchQuery('Douglas Adams', (...args) => {
            callback(...args);
            resolve();
        });
    });
    const calls = fetchMock.calls();
    expect(calls).toHaveLength(2);
    const firstUrl = new URL(calls[0][0]);
    const secondUrl = new URL(calls[1][0]);

    expect(firstUrl.searchParams.get('language')).toEqual('zh-cn');
    expect(secondUrl.searchParams.get('language')).toEqual('zh');
    expect(callback).toHaveBeenCalledWith(null, successResponse.search);
    });

    it('returns an error when the search query is empty', function() {
        const callback = fn();

        wikidata.itemsForSearchQuery('', callback);
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback.mock.calls[0][0]).toEqual(new Error('No query'));
        expect(fetchMock.calls()).toHaveLength(0);
    });

    it('returns an error when the API responds with an error', async function() {
        const callback = fn();
        const errorResponse = {
            error: {
                code: 'invalid-parameter',
                info: 'Invalid request parameter'
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbsearchentities'), {
            body: errorResponse,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        await new Promise(resolve => {
            wikidata.itemsForSearchQuery('Douglas Adams', (...args) => {
                callback(...args);
                resolve();
            }, 'en');
        });

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback.mock.calls[0][0]).toBeInstanceOf(Error);
        expect(callback.mock.calls[0][0].message).toEqual(JSON.stringify(errorResponse.error));
        expect(fetchMock.calls()).toHaveLength(1);
    });    

    it('returns an empty object when the search results are missing', async function() {
        const callback = fn();
        const response = {};

        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbsearchentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        
        });

        await new Promise(resolve => {
            wikidata.itemsForSearchQuery('Douglas Adams', (...args) => {
                callback(...args);
                resolve();
            });
        });

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(null, {});
        expect(fetchMock.calls()).toHaveLength(1);
    });    

    it('returns an error when the network request fails', async function() {
        const callback = fn();

        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbsearchentities'), {
            throws: new Error('Network failure')
        });
        
        await new Promise(resolve => {
            wikidata.itemsForSearchQuery('Douglas Adams', (...args) => {
                callback(...args);
                resolve();
            });
        });

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback.mock.calls[0][0]).toBeInstanceOf(Error);
        expect(callback.mock.calls[0][0].message).toEqual('Network failure');
        expect(fetchMock.calls()).toHaveLength(1);
    });

    it('returns an error when the article title is empty', function() {
        const callback = fn();
        wikidata.itemsByTitle('en', '', callback);
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback.mock.calls[0][0]).toEqual(new Error('No title'));
        expect(fetchMock.calls()).toHaveLength(0);
    });

    it('returns entities for a Wikipedia article title', async function() {
        const callback = fn();
        const response = {
            entities: {
                Q42: {
                id: 'Q42',
                title: 'Douglas Adams'
                }
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        await new Promise(resolve => {
            wikidata.itemsByTitle('zh-cn', 'Douglas Adams', (...args) => {
            callback(...args);
            resolve();
            });
        });

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(null, response.entities);
        expect(fetchMock.calls()).toHaveLength(1);

        const url = new URL(fetchMock.calls()[0][0]);

        expect(url.searchParams.get('action')).toEqual('wbgetentities');
        expect(url.searchParams.get('format')).toEqual('json');
        expect(url.searchParams.get('formatversion')).toEqual('2');
        expect(url.searchParams.get('sites')).toEqual('zh_cnwiki');
        expect(url.searchParams.get('titles')).toEqual('Douglas Adams');
        expect(url.searchParams.get('languages')).toEqual('en');
        expect(url.searchParams.get('origin')).toEqual('*');
    });

    it('defaults to English when no language is provided', async function() {
        const callback = fn();
        const response = {
            entities: {
                Q42: {
                    id: 'Q42',
                    title: 'Douglas Adams'
                }
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        await new Promise(resolve => {
            wikidata.itemsByTitle(undefined, 'Douglas Adams', (...args) => {
                callback(...args);
                resolve();
            });
        });
        expect(callback).toHaveBeenCalledWith(null, response.entities);
        expect(fetchMock.calls()).toHaveLength(1);

        const url = new URL(fetchMock.calls()[0][0]);
        expect(url.searchParams.get('sites')).toEqual('enwiki');
    });

    it('returns an error when the article lookup API responds with an error', async function() {
        const callback = fn();
        const errorResponse = {
            error: {
                code: 'invalid-parameter',
                info: 'Invalid request parameter'
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: errorResponse,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        await new Promise(resolve => {
            wikidata.itemsByTitle('en', 'Douglas Adams', (...args) => {
                callback(...args);
                resolve();
            });
        });

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback.mock.calls[0][0]).toBeInstanceOf(Error);
        expect(callback.mock.calls[0][0].message).toEqual(JSON.stringify(errorResponse.error));
        expect(fetchMock.calls()).toHaveLength(1);
    });

    it('returns an empty object when the article entities are missing', async function() {
        const callback = fn();
        const response = {};
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        await new Promise(resolve => {
            wikidata.itemsByTitle('en', 'Douglas Adams', (...args) => {
                callback(...args);
                resolve();
            });
        });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(null, {});
        expect(fetchMock.calls()).toHaveLength(1);
    });

    it('normalizes language codes and excludes en-us', function() {
         const originalLocaleCodes = iD.localizer.localeCodes;
        iD.localizer.localeCodes = () => ['EN-US', 'FR', 'ZH-CN', 'EN'];

        const result = wikidata.languagesToQuery();

        iD.localizer.localeCodes = originalLocaleCodes;

        expect(result).toEqual(['fr', 'zh-cn', 'en']);
    });

    it('returns an error when the QID is empty', function() {
        const callback = fn();
        wikidata.entityByQID('', callback);
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback.mock.calls[0][0]).toEqual(new Error('No qid'));
        expect(fetchMock.calls()).toHaveLength(0);
    });

    it('returns an entity for a QID', async function() {
    const callback = fn();
    const response = {
        entities: {
            Q42: {
                id: 'Q42',
                type: 'item',
                labels: {
                    en: { language: 'en', value: 'Douglas Adams' }
                }
            }
        }
    };
    fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
        body: response,
        status: 200,
        headers: { 'content-type': 'application/json' }
    });
    await new Promise(resolve => {
        wikidata.entityByQID('Q42', (...args) => {
            callback(...args);
            resolve();
        });
    });
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(null, response.entities.Q42);
    expect(fetchMock.calls()).toHaveLength(1);

    const url = new URL(fetchMock.calls()[0][0]);

    expect(url.searchParams.get('action')).toEqual('wbgetentities');
    expect(url.searchParams.get('ids')).toEqual('Q42');
    expect(url.searchParams.get('props')).toEqual('labels|descriptions|claims|sitelinks');
    expect(url.searchParams.get('languages')).toEqual('en');
    expect(url.searchParams.get('sitefilter')).toEqual('enwiki');
    expect(url.searchParams.get('languagefallback')).toEqual('1');
    expect(url.searchParams.get('origin')).toEqual('*');
    });

    it('returns an error when the QID lookup API responds with an error', async function() {
        const callback = fn();
        const errorResponse = {
            error: {
                code: 'invalid-parameter',
                info: 'Invalid request parameter'
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: errorResponse,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        await new Promise(resolve => {
            wikidata.entityByQID('Q42', (...args) => {
                callback(...args);
                resolve();
            });
        });

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback.mock.calls[0][0]).toBeInstanceOf(Error);
        expect(callback.mock.calls[0][0].message).toEqual(JSON.stringify(errorResponse.error));
        expect(fetchMock.calls()).toHaveLength(1);
    });

    it('returns an error when either article lookup or QID lookup network request fails', async function() {
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            throws: new Error('Network failure')
        });
        const articleCallback = fn();

        await new Promise(resolve => {
            wikidata.itemsByTitle('en', 'Douglas Adams', (...args) => {
            articleCallback(...args);
            resolve();
            });
        });
        expect(articleCallback).toHaveBeenCalledTimes(1);
        expect(articleCallback.mock.calls[0][0]).toBeInstanceOf(Error);
        expect(articleCallback.mock.calls[0][0].message).toEqual('Network failure');

        const qidCallback = fn();

        await new Promise(resolve => {
            wikidata.entityByQID('Q42', (...args) => {
            qidCallback(...args);
            resolve();
            });
        });
        expect(qidCallback).toHaveBeenCalledTimes(1);
        expect(qidCallback.mock.calls[0][0]).toBeInstanceOf(Error);
        expect(qidCallback.mock.calls[0][0].message).toEqual('Network failure');

        expect(fetchMock.calls()).toHaveLength(2);
    });

    it('returns an empty object when the requested QID is missing', async function() {
        const callback = fn();
        const response = {
            entities: {}
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        await new Promise(resolve => {
            wikidata.entityByQID('Q42', (...args) => {
                callback(...args);
                resolve();
            });
        });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(null, {});
        expect(fetchMock.calls()).toHaveLength(1);
    });

    it('returns Wikidata documentation with preferred description, image and Wikipedia link', async function() {
        const callback = fn();

        originalLanguagesToQuery = wikidata.languagesToQuery;
        wikidata.languagesToQuery = () => ['fr', 'en'];
        const response = {
            entities: {
                Q42: {
                    id: 'Q42',
                    descriptions: {
                        en: { language: 'en', value: 'English description' },
                        fr: { language: 'fr', value: 'Description française' }
                    },
                    claims: {
                        P154: [{
                            mainsnak: {
                            datavalue: { value: 'Example_logo.png' }
                            }
                        }],
                        P18: [{
                            mainsnak: {
                                 datavalue: { value: 'Example_image.jpg' }
                            }
                        }]
                    },
                    sitelinks: {
                        enwiki: { title: 'Douglas Adams' },
                        frwiki: { title: 'Douglas Adams français' }
                    }
                }
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        let result;

        await new Promise(resolve => {
            wikidata.getDocs({ qid: 'Q42' }, (...args) => {
                callback(...args);
                result = args[1];
                resolve();
            });
        });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(null, expect.any(Object));

        expect(result.title).toEqual('Q42');
        expect(result.descriptionLocaleCode).toEqual('fr');
        const element = document.createElement('div');
        d3_select(element).call(result.description);

        expect(element.textContent).toEqual('Description française');
    
    });

    it('falls back to the first available description when no preferred language matches', async function() {
        const callback = fn();

        originalLanguagesToQuery = wikidata.languagesToQuery;
        wikidata.languagesToQuery = () => ['fr', 'en'];
        const response = {
            entities: {
                Q42: {
                    id: 'Q42',
                    descriptions: {
                            de: { language: 'de', value: 'Deutsche Beschreibung' }
                    }
                }
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        let result;

        await new Promise(resolve => {
            wikidata.getDocs({ qid: 'Q42' }, (...args) => {
                callback(...args);
                result = args[1];
                resolve();
            });
        });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(null, expect.any(Object));

        expect(result.descriptionLocaleCode).toEqual('de');

        const element = document.createElement('div');
        d3_select(element).call(result.description);

        expect(element.textContent).toEqual('Deutsche Beschreibung');
    });

    it('uses the P18 image when the P154 logo is unavailable', async function() {
        const callback = fn();

        originalLanguagesToQuery = wikidata.languagesToQuery;
        wikidata.languagesToQuery = () => ['fr', 'en'];
        const response = {
            entities: {
                Q42: {
                    id: 'Q42',
                    claims: {
                        P154: [{
                            mainsnak: {
                                datavalue: { value: '' }
                            }
                        }],
                        P18: [{
                            mainsnak: {
                                datavalue: { value: 'Example_image.jpg' }
                            }   
                        }]                        
                    }
                }
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        let result;

        await new Promise(resolve => {
            wikidata.getDocs({ qid: 'Q42' }, (...args) => {
                callback(...args);
                result = args[1];
                resolve();
            });
        });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(null, expect.any(Object));

        const imageURL = new URL(result.imageURL);

        expect(imageURL.origin + imageURL.pathname).toEqual('https://commons.wikimedia.org/w/index.php');
        expect(imageURL.searchParams.get('title')).toEqual('Special:Redirect/file/Example_image.jpg');
        expect(imageURL.searchParams.get('width')).toEqual('400');
    });

    it('returns documentation without an image or Wikipedia link when they are unavailable', async function() {
        const callback = fn();

        originalLanguagesToQuery = wikidata.languagesToQuery;
        wikidata.languagesToQuery = () => ['fr', 'en'];

        const response = {
            entities: {
                Q42: {
                    id: 'Q42'
                }
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        let result;

        await new Promise(resolve => {
            wikidata.getDocs({ qid: 'Q42' }, (...args) => {
                callback(...args);
                result = args[1];
                resolve();
            });
        });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(null, expect.any(Object));

        expect(result.title).toEqual('Q42');
        expect(result.editURL).toEqual('https://www.wikidata.org/wiki/Q42');
        expect(result.descriptionLocaleCode).toEqual('');

        const descriptionElement = d3_select(document.createElement('div'));
        result.description(descriptionElement);

        expect(descriptionElement.text()).toEqual('');
        expect(result.imageURL).toBeUndefined();
        expect(result.wiki).toBeUndefined();
    });

    it('uses the English Wikipedia reference label when the interface language is not English', async function() {
        const callback = fn();
        originalLanguagesToQuery = wikidata.languagesToQuery;
        wikidata.languagesToQuery = () => ['fr', 'en'];

        originalLanguageCode = iD.localizer.languageCode;
        iD.localizer.languageCode = () => 'fr';
        const response = {
            entities: {
                Q42: {
                    id: 'Q42',
                    sitelinks: {
                        enwiki: { title: 'Douglas Adams' }
                    }
                }
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: response,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        let result;

        await new Promise(resolve => {
            wikidata.getDocs({ qid: 'Q42' }, (...args) => {
                callback(...args);
                result = args[1];
                resolve();
            });
        });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(null, expect.any(Object));

        expect(result.wiki).toEqual({
            title: 'Douglas Adams',
            text: 'inspector.wiki_en_reference',
            url: 'https://en.wikipedia.org/wiki/Douglas_Adams'
        });
    });
        
    it('returns an error when the QID lookup fails in getDocs', async function() {
        const callback = fn();
        const errorResponse = {
            error: {
                code: 'invalid-parameter',
                info: 'Invalid request parameter'
            }
        };
        fetchMock.mock(new RegExp('\/w\/api\.php.*action=wbgetentities'), {
            body: errorResponse,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });
        await new Promise(resolve => {
            wikidata.getDocs({ qid: 'Q42' }, (...args) => {
                callback(...args);
                resolve();
            });
        });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(expect.any(Error));
        expect(callback.mock.calls[0][0].message).toEqual(
            JSON.stringify(errorResponse.error)
        );
    });


    it('does not retry when an explicit regional language is unsupported', async function() {
        const callback = fn();

        originalLanguagesToQuery = wikidata.languagesToQuery;
        wikidata.languagesToQuery = () => ['zh-cn'];

        const errorResponse = {
            error: { 
                code: 'badvalue',
                info: 'Invalid language code: zh-cn'
            }
        };

        fetchMock.mock(new RegExp('\\/w\\/api\\.php.*action=wbsearchentities'), {
            body: errorResponse,
            status: 200,
            headers: { 'content-type': 'application/json' }
        });

        await new Promise(resolve => {
            wikidata.itemsForSearchQuery('Douglas Adams', (...args) => {
                callback(...args);
                resolve();
            }, 'zh-cn');
        });

        const calls = fetchMock.calls();
        expect(calls).toHaveLength(1);

        const requestUrl = new URL(calls[0][0]);
        expect(requestUrl.searchParams.get('language')).toEqual('zh-cn');

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback.mock.calls[0][0]).toBeInstanceOf(Error);
        expect(callback.mock.calls[0][0].message).toEqual(
            JSON.stringify(errorResponse.error)
        );
    });
});
