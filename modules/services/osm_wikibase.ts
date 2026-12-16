/* eslint-disable @typescript-eslint/no-this-alias */
import { debounce } from 'es-toolkit';
import type { Claim, Item, PropertyId, ItemId, MonolingualTextSnakDataValue, Site, SnakWithValue, WikibaseItemSnakDataValue } from 'wikibase-sdk';
import type { WikibaseApiResponse, WikibaseResult } from './wikidata';
import { localizer } from '../core/localizer';
import { utilQsString } from '../util';
import { handleApiErrors } from '../util/error';


var apibase = 'https://wiki.openstreetmap.org/w/api.php';
var _inflight: { [url: string]: AbortController } = {};
var _wikibaseCache: { [sitelink: string]: Item } = {};
var _localeIDs: { [locale: string]: false | ItemId } = { en: false };

interface ItemResult {
    rtype?: Item;
    key?: Item;
    tag?: Item;
}

interface Params {
    key: string;
    value?: string;
    langCodes: string[];
    debounce?: boolean;
}

var debouncedRequest = debounce(request, 500, { edges: [ 'trailing' ] }) as typeof request;

function request<T>(url: string, callback: Callback<T>) {
    if (_inflight[url]) return;
    var controller = new AbortController();
    _inflight[url] = controller;

    fetch(url, { signal: controller.signal })
        .then(handleApiErrors)
        .then((r): Promise<T> => r.json())
        .then(function(result) {
            delete _inflight[url];
            if (callback) callback(null, result!);
        })
        .catch(function(err) {
            delete _inflight[url];
            if (err.name === 'AbortError') return;
            if (callback) callback(err);
        });
}


export default {

    init: function() {
        _inflight = {};
        _wikibaseCache = {};
        _localeIDs = {};
    },


    reset: function() {
        Object.values(_inflight).forEach(function(controller) { controller.abort(); });
        _inflight = {};
    },


    /**
     * Get the best value for the property, or undefined if not found
     * @param entity object from wikibase
     * @param property string e.g. 'P4' for image
     * @param langCode string e.g. 'fr' for French
     */
    claimToValue: function(entity: Item, property: PropertyId, langCode: string) {
        if (!entity.claims?.[property]) return undefined;
        var locale = _localeIDs[langCode];
        let preferredPick: Claim | undefined;
        let localePick: Claim | undefined;

        entity.claims[property].forEach(function(stmt) {
            // If exists, use value limited to the needed language (has a qualifier P26 = locale)
            // Or if not found, use the first value with the "preferred" rank
            if (!preferredPick && stmt.rank === 'preferred') {
                preferredPick = stmt;
            }
            if (locale && stmt.qualifiers && stmt.qualifiers.P26 &&
                (<WikibaseItemSnakDataValue>(<SnakWithValue>stmt.qualifiers.P26[0]).datavalue).value.id === locale
            ) {
                localePick = stmt;
            }
        });

        var result = localePick || preferredPick;
        if (result) {
            var datavalue = (<SnakWithValue>result.mainsnak).datavalue;
            return datavalue.type === 'wikibase-entityid' ? datavalue.value.id : datavalue.value;
        } else {
            return undefined;
        }
    },


    /**
     * Convert monolingual property into a key-value object (language -> value)
     * @param entity object from wikibase
     * @param property string e.g. 'P31' for monolingual wiki page title
     */
    monolingualClaimToValueObj: function(entity: Item | undefined, property: PropertyId) {
        if (!entity || !entity.claims?.[property]) return undefined;

        return entity.claims[property].reduce<{ [lang: string]: string }>(function(acc, obj) {
            var value = (<MonolingualTextSnakDataValue>(<SnakWithValue>obj.mainsnak).datavalue).value;
            acc[value.language] = value.text;
            return acc;
        }, {});
    },


    toSitelink: function(key: string, value?: string) {
        var result = value ? ('Tag:' + key + '=' + value) : 'Key:' + key;
        return result.replace(/_/g, ' ').trim();
    },

    /**
     * Converts text like `tag:...=...` into clickable links
     *
     * @param unsafeText - unsanitized text
     */
    linkifyWikiText(unsafeText: string): d3.Selector {
        return (selection) => {
            const segments = unsafeText.split(/(key|tag):([\w-]+)(=([\w-]+))?/g);

            for (let i = 0; i < segments.length; i += 5) {
                const [plainText, , key, , value] = segments.slice(i);

                if (plainText) {
                    selection
                        .append('span')
                        .text(plainText);
                }

                if (key) {
                    selection
                        .append('a')
                        .attr('href', `https://wiki.openstreetmap.org/wiki/${this.toSitelink(key, value)}`)
                        .attr('target', '_blank')
                        .attr('rel', 'noreferrer')
                        .append('code')
                            .text(`${key}=${value || '*'}`);
                }
            }
        };
    },


    //
    // Pass params object of the form:
    // {
    //   key: 'string',
    //   value: 'string',
    //   langCode: 'string'
    // }
    //
    getEntity: function(params: Params, callback: Callback<ItemResult>) {
        var doRequest = params.debounce ? debouncedRequest : request;
        var that = this;
        var titles = [];
        var result: ItemResult = {};
        var rtypeSitelink = (params.key === 'type' && params.value) ? ('Relation:' + params.value).replace(/_/g, ' ').trim() : false;
        var keySitelink = params.key ? this.toSitelink(params.key) : false;
        var tagSitelink = (params.key && params.value) ? this.toSitelink(params.key, params.value) : false;

        if (params.langCodes) {
            params.langCodes.forEach(function(langCode) {
                if (_localeIDs[langCode] === undefined) {
                    // If this is the first time we are asking about this locale,
                    // fetch corresponding entity (if it exists), and cache it.
                    // If there is no such entry, cache `false` value to avoid re-requesting it.
                    let localeSitelink = ('Locale:' + langCode).replace(/_/g, ' ').trim();
                    titles.push(localeSitelink);

                    // initialize with false, such that if locale ID is not found in first request,
                    // it will not be retried in further queries
                    that.addLocale(langCode, false);
                }
            });
        }

        if (rtypeSitelink) {
            if (_wikibaseCache[rtypeSitelink]) {
                result.rtype = _wikibaseCache[rtypeSitelink];
            } else {
                titles.push(rtypeSitelink);
            }
        }

        if (keySitelink) {
            if (_wikibaseCache[keySitelink]) {
                result.key = _wikibaseCache[keySitelink];
            } else {
                titles.push(keySitelink);
            }
        }

        if (tagSitelink) {
            if (_wikibaseCache[tagSitelink]) {
                result.tag = _wikibaseCache[tagSitelink];
            } else {
                titles.push(tagSitelink);
            }
        }

        if (!titles.length) {
            // Nothing to do, we already had everything in the cache
            return callback(null, result);
        }

        // Requesting just the user language code
        // If backend recognizes the code, it will perform proper fallbacks,
        // and the result will contain the requested code. If not, all values are returned:
        // {"zh-tw":{"value":"...","language":"zh-tw","source-language":"zh-hant"}
        // {"pt-br":{"value":"...","language":"pt","for-language":"pt-br"}}
        var obj = {
            action: 'wbgetentities',
            sites: 'wiki',
            titles: titles.join('|'),
            languages: params.langCodes.join('|'),
            languagefallback: 1,
            origin: '*',
            format: 'json',
            // There is an MW Wikibase API bug https://phabricator.wikimedia.org/T212069
            // We shouldn't use v1 until it gets fixed, but should switch to it afterwards
            // formatversion: 2,
        };

        var url = apibase + '?' + utilQsString(obj);
        doRequest<WikibaseApiResponse>(url, function(err, d) {
            if (err || !d) {
                callback(err || new Error('no result'));
            } else if (!d.success || d.error) {
                const errorMessage = d.error?.info || 'Unknown Error';
                callback(new Error(errorMessage));
            } else {
                Object.values(d.entities).forEach(function(res) {
                    // @ts-expect-error -- this should be impossible, keep it just in case
                    if (res.missing !== '') {

                        var title = res.sitelinks?.[<Site>'wiki']?.title;
                        if (title === rtypeSitelink) {
                            _wikibaseCache[rtypeSitelink] = res;
                            result.rtype = res;
                        } else if (title === keySitelink) {
                            _wikibaseCache[keySitelink] = res;
                            result.key = res;
                        } else if (title === tagSitelink) {
                            _wikibaseCache[tagSitelink] = res;
                            result.tag = res;
                        } else if (title?.startsWith('Locale:')) {
                            const langCode = title.replace(/ /g, '_').replace(/^Locale:/, '');
                            that.addLocale(langCode, res.id);
                        } else {
                            console.error('Unexpected title ' + title);
                        }
                    }
                });

                callback(null, result);
            }
        });
    },


    // Get an result object used to display tag documentation
    // {
    //   title:        'string',
    //   description:  'string',
    //   editURL:      'string',
    //   imageURL:     'string',
    //   wiki:         { title: 'string', text: 'string', url: 'string' }
    // }
    //
    getDocs: function(params: Params, callback: Callback<WikibaseResult>) {
        var that = this;
        var langCodes = localizer.localeCodes().map(function(code) {
            return code.toLowerCase();
        });
        params.langCodes = langCodes;

        this.getEntity(params, function(err, data) {
            if (err) {
                callback(err);
                return;
            }

            var entity = data?.rtype || data?.tag || data?.key;
            if (!entity || !data) {
                callback(new Error('No entity'));
                return;
            }

            var i;
            var description;
            for (i in langCodes) {
                let code = langCodes[i];
                if (entity.descriptions?.[code]?.language === code) {
                    description = entity.descriptions[code];
                    break;
                }
            }
            if (!description && entity.descriptions && Object.values(entity.descriptions).length) description = Object.values(entity.descriptions)[0];

            // prepare result
            var result: WikibaseResult = {
                title: entity.title!,
                description: that.linkifyWikiText(description?.value || ''),
                descriptionLocaleCode: description ? description.language : '',
                editURL: 'https://wiki.openstreetmap.org/wiki/' + entity.title
            };

            // add image
            if (entity.claims) {
                var imageroot;
                var image = that.claimToValue(entity, 'P4', langCodes[0]);
                if (image) {
                    imageroot = 'https://commons.wikimedia.org/w/index.php';
                } else {
                    image = that.claimToValue(entity, 'P28', langCodes[0]);
                    if (image) {
                        imageroot = 'https://wiki.openstreetmap.org/w/index.php';
                    }
                }
                if (imageroot && image) {
                    result.imageURL = imageroot + '?' + utilQsString({
                        title: 'Special:Redirect/file/' + image,
                        width: 400
                    });
                }
            }

            // Try to get a wiki page from tag data item first, followed by the corresponding key data item.
            // If neither tag nor key data item contain a wiki page in the needed language nor English,
            // get the first found wiki page from either the tag or the key item.
            var rtypeWiki = that.monolingualClaimToValueObj(data.rtype, 'P31');
            var tagWiki = that.monolingualClaimToValueObj(data.tag, 'P31');
            var keyWiki = that.monolingualClaimToValueObj(data.key, 'P31');

            var wikis = [rtypeWiki, tagWiki, keyWiki];
            for (i in wikis) {
                var wiki = wikis[i];
                for (var j in langCodes) {
                    var code = langCodes[j];
                    var referenceId = (langCodes[0].split('-')[0] !== 'en' && code.split('-')[0] === 'en') ? 'inspector.wiki_en_reference' : 'inspector.wiki_reference';
                    var info = getWikiInfo(wiki, code, referenceId);
                    if (info) {
                        result.wiki = info;
                        break;
                    }
                }
                if (result.wiki) break;
            }

            callback(null, result);


            // Helper method to get wiki info if a given language exists
            function getWikiInfo(wiki: Record<string, string> | undefined, langCode: string, tKey: string) {
                if (wiki && wiki[langCode]) {
                    return {
                        title: wiki[langCode],
                        text: tKey,
                        url: 'https://wiki.openstreetmap.org/wiki/' + wiki[langCode]
                    };
                }
            }
        });
    },

    getLocaleIDs: () => _localeIDs,


    addLocale: function(langCode: string, qid: ItemId | false) {
        // Makes it easier to unit test
        _localeIDs[langCode] = qid;
    },


    apibase: function(val: string) {
        if (!arguments.length) return apibase;
        apibase = val;
        return this;
    }

};
