import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
    listAirlines,
    listAlliances,
    type Airline,
    type Alliance,
} from 'soaring-symbols'
import {
    aliasNames,
    airlinesUrl,
    allianceLabel,
    alliancesUrl,
    assetUrl,
    cdnBase,
    DATA_LINE,
    earlierMarks,
    getAssetTiles,
    hasMarks,
    isAirline,
    isAirlineList,
    isAllianceList,
    isLineRelease,
    layerName,
    markTitle,
    otherTails,
    rowKey,
    rowLabel,
    searchAirlines,
    searchAlliances,
    setDataVersion,
    thumbnailUrl,
    darkThumbnailUrl,
    tintSvg,
} from '../src/data.ts'

const CDN = cdnBase(DATA_LINE)

// Releases of the line the plugin reads, and of other lines, so moving
// DATA_LINE to a new line needs no change here
const [major, minor] = DATA_LINE.split('.').map(Number)
const release = (patch: number) => `${DATA_LINE}.${patch}`
const nextLine = `${major}.${minor + 1}.0`
const earlierLine = `${major}.${Math.max(minor - 1, 0)}.9`
const airlines = listAirlines()
const names = (list: { name: string }[]) => list.map((a) => a.name)

const fake = (overrides: Partial<Airline>): Airline => ({
    name: 'Test Air',
    iata: 'TT',
    icao: 'TST',
    country: 'VN',
    slug: 'test-air',
    assets: {},
    ...overrides,
})

describe('searchAirlines', () => {
    it('lists every airline for an empty query, defunct ones last', () => {
        const results = searchAirlines(airlines, '  ')
        assert.equal(results.length, airlines.length)
        const firstDefunct = results.findIndex((a) => a.defunct)
        if (firstDefunct >= 0) {
            assert.ok(results.slice(firstDefunct).every((a) => a.defunct))
        }
    })

    it('puts an exact IATA or ICAO code first, in any case', () => {
        assert.equal(searchAirlines(airlines, 'vn')[0].name, 'Vietnam Airlines')
        assert.equal(
            searchAirlines(airlines, 'HVN')[0].name,
            'Vietnam Airlines',
        )
    })

    it('ranks names that start with the query before other matches', () => {
        const list = [
            fake({ name: 'Royal Air', slug: 'royal-air', iata: 'R1' }),
            fake({ name: 'Air Example', slug: 'air-example', iata: 'A1' }),
            fake({ name: 'Fairways', slug: 'fairways', iata: 'F1' }),
        ]
        assert.deepEqual(names(searchAirlines(list, 'air')), [
            'Air Example',
            'Royal Air',
            'Fairways',
        ])
    })

    it('matches an alias as it matches the name', () => {
        const swiss = fake({
            name: 'Swiss International Air Lines',
            slug: 'swiss-international-air-lines',
            iata: 'LX',
            aliases: [{ name: 'SWISS', slug: 'swiss' }],
        } as Partial<Airline>)
        const list = [
            fake({ name: 'Air Swisslike', slug: 'air-swisslike', iata: 'S1' }),
            swiss,
        ]
        // Its alias starts with the query, the other only has it in a word
        assert.deepEqual(names(searchAirlines(list, 'swiss')), [
            'Swiss International Air Lines',
            'Air Swisslike',
        ])
        assert.deepEqual(aliasNames(swiss), ['SWISS'])
        assert.deepEqual(aliasNames(fake({})), [])
    })

    it('matches the callsign and slug', () => {
        const list = [fake({ callsign: 'SKY HOPPER' })]
        assert.equal(searchAirlines(list, 'hopper').length, 1)
        assert.equal(searchAirlines(list, 'test-air').length, 1)
        assert.equal(searchAirlines(list, 'nothing').length, 0)
    })

    it('puts an active airline before a defunct one at the same rank', () => {
        const list = [
            fake({ name: 'Old Air', defunct: true }),
            fake({ name: 'New Air', slug: 'new-air' }),
        ]
        assert.deepEqual(names(searchAirlines(list, 'TT')), [
            'New Air',
            'Old Air',
        ])
    })
})

describe('getAssetTiles', () => {
    it('returns color and mono tiles in logo, icon, tail order', () => {
        const airline = fake({
            assets: {
                tail: {
                    color: true,
                    mono: false,
                    dark: false,
                    colors: ['#ff0000'],
                },
                icon: { color: false, mono: true, dark: false, colors: [] },
                logo: {
                    color: true,
                    mono: true,
                    dark: false,
                    colors: ['#000000'],
                },
            },
        })
        assert.deepEqual(
            getAssetTiles(airline).map((t) => t.variant),
            ['logo', 'logo-mono', 'icon-mono', 'tail'],
        )
        assert.equal(
            getAssetTiles(airline)[1].url,
            `${CDN}/airlines/test-air/logo-mono.svg`,
        )
    })

    it('adds a dark tile for a mark with a version for dark backgrounds', () => {
        const airline = fake({
            assets: {
                logo: { color: true, mono: true, dark: true, colors: [] },
            },
        } as Partial<Airline>)
        const tiles = getAssetTiles(airline)
        assert.deepEqual(
            tiles.map((t) => [t.variant, t.mono, t.dark]),
            [
                ['logo', false, false],
                ['logo-mono', true, false],
                ['logo-dark', false, true],
            ],
        )
        assert.equal(tiles[2].url, `${CDN}/airlines/test-air/logo-dark.svg`)
        assert.equal(layerName(airline, tiles[2]), 'Test Air logo (dark)')
    })

    it('lists a stacked logo after the logo', () => {
        const airline = fake({
            assets: {
                icon: { color: true, mono: false, dark: false, colors: [] },
                'logo-stacked': {
                    color: true,
                    mono: true,
                    dark: false,
                    colors: [],
                },
                logo: { color: true, mono: false, dark: false, colors: [] },
            },
        } as Partial<Airline>)
        const tiles = getAssetTiles(airline)
        assert.deepEqual(
            tiles.map((t) => t.variant),
            ['logo', 'logo-stacked', 'logo-stacked-mono', 'icon'],
        )
        assert.equal(
            tiles[2].url,
            `${CDN}/airlines/test-air/logo-stacked-mono.svg`,
        )
        assert.equal(
            layerName(airline, tiles[2]),
            'Test Air stacked logo (mono)',
        )
    })

    it('gives every bundled airline at least one tile', () => {
        for (const airline of airlines) {
            assert.ok(getAssetTiles(airline).length > 0, airline.name)
        }
    })
})

describe('thumbnailUrl', () => {
    it('prefers the icon, then the logo, in color when it can', () => {
        const airline = fake({
            assets: {
                logo: { color: true, mono: true, dark: false, colors: [] },
                icon: { color: false, mono: true, dark: false, colors: [] },
            },
        })
        assert.equal(thumbnailUrl(airline), assetUrl(airline, 'icon-mono'))
        assert.equal(thumbnailUrl(fake({})), undefined)
    })
})

describe('darkThumbnailUrl', () => {
    it('gives the dark version of the file thumbnailUrl picks', () => {
        const airline = fake({
            assets: {
                logo: { color: true, mono: true, dark: true, colors: [] },
                icon: { color: true, mono: true, dark: true, colors: [] },
            },
        })
        assert.equal(darkThumbnailUrl(airline), assetUrl(airline, 'icon-dark'))
    })

    it('is undefined when that file has no dark version, even if another does', () => {
        const airline = fake({
            assets: {
                logo: { color: true, mono: true, dark: true, colors: [] },
                icon: { color: true, mono: true, dark: false, colors: [] },
            },
        })
        assert.equal(darkThumbnailUrl(airline), undefined)
        assert.equal(darkThumbnailUrl(fake({})), undefined)
    })
})

describe('tintSvg', () => {
    const svg = '<svg fill="currentColor"><path stroke="currentcolor"/></svg>'

    it('replaces currentColor with the color', () => {
        assert.equal(
            tintSvg(svg, '#d99e09'),
            '<svg fill="#d99e09"><path stroke="#d99e09"/></svg>',
        )
    })

    it('leaves the SVG alone for anything but a six-digit hex color', () => {
        assert.equal(tintSvg(svg, 'red'), svg)
        assert.equal(tintSvg(svg, '#fff" onload="x'), svg)
    })
})

describe('isAirlineList', () => {
    it('accepts the bundled list and rejects anything else', () => {
        assert.ok(isAirlineList(airlines))
        assert.ok(!isAirlineList([]))
        assert.ok(!isAirlineList({}))
        assert.ok(!isAirlineList([{ slug: 'x' }]))
    })
})

describe('layerName', () => {
    it('names the airline, the type and a mono variant', () => {
        const airline = fake({})
        const [logo, mono] = getAssetTiles(
            fake({
                assets: {
                    logo: { color: true, mono: true, dark: false, colors: [] },
                },
            }),
        )
        assert.equal(layerName(airline, logo), 'Test Air logo')
        assert.equal(layerName(airline, mono), 'Test Air logo (mono)')
    })
})

describe('exact release URLs', () => {
    const cdn = 'https://cdn.jsdelivr.net/npm/soaring-symbols'
    const air = fake({
        assets: { logo: { color: true, mono: false, dark: false, colors: [] } },
    })

    it('accepts only exact releases of the line', () => {
        assert.equal(isLineRelease(release(0)), true)
        for (const version of [
            DATA_LINE,
            earlierLine,
            nextLine,
            `${release(0)}-beta`,
            `1${release(0)}`,
            undefined,
            24,
        ]) {
            assert.equal(isLineRelease(version), false, String(version))
        }
    })

    it("loads airlines.json from the release, or the line when it's unknown", () => {
        assert.equal(
            airlinesUrl(release(0)),
            `${cdn}@${release(0)}/dist/airlines.json`,
        )
        assert.equal(
            airlinesUrl(undefined),
            `${cdn}@${DATA_LINE}/dist/airlines.json`,
        )
    })

    it('loads files from the release the list came from', () => {
        setDataVersion(release(1))
        assert.equal(
            assetUrl(air, 'logo'),
            `${cdn}@${release(1)}/dist/airlines/test-air/logo.svg`,
        )
        setDataVersion(earlierLine)
        assert.equal(
            assetUrl(air, 'logo'),
            `${cdn}@${DATA_LINE}/dist/airlines/test-air/logo.svg`,
        )
        setDataVersion()
        assert.equal(
            assetUrl(air, 'logo'),
            `${cdn}@${DATA_LINE}/dist/airlines/test-air/logo.svg`,
        )
    })
})

describe('earlier marks', () => {
    const info = (color: boolean, mono: boolean) => ({
        color,
        mono,
        dark: false,
        colors: [],
    })
    const air = fake({
        name: 'Korean Air',
        slug: 'korean-air',
        assets: { logo: info(true, true) },
        history: [
            { since: 1969, assets: { logo: info(true, false) } },
            {
                since: 1984,
                assets: { logo: info(true, false), icon: info(true, true) },
            },
        ],
    })

    it('lists them newest first, and none for older data', () => {
        assert.deepEqual(
            earlierMarks(air).map((mark) => mark.since),
            [1984, 1969],
        )
        assert.deepEqual(earlierMarks(fake({})), [])
    })

    it("loads an older mark's files from its history folder", () => {
        setDataVersion()
        const [newest] = earlierMarks(air)
        const tiles = getAssetTiles(air, newest)
        assert.deepEqual(
            tiles.map((tile) => [tile.url, tile.since]),
            [
                [`${CDN}/airlines/korean-air/history/1984/logo.svg`, 1984],
                [`${CDN}/airlines/korean-air/history/1984/icon.svg`, 1984],
                [`${CDN}/airlines/korean-air/history/1984/icon-mono.svg`, 1984],
            ],
        )
        assert.equal(getAssetTiles(air)[0].since, undefined)
    })

    it('names their layers with the year', () => {
        const [newest] = earlierMarks(air)
        const [logo, , iconMono] = getAssetTiles(air, newest)
        assert.equal(layerName(air, logo), 'Korean Air logo (1984)')
        assert.equal(layerName(air, iconMono), 'Korean Air icon (1984, mono)')
        assert.equal(
            layerName(air, getAssetTiles(air)[1]),
            'Korean Air logo (mono)',
        )
    })
})

describe('other tails', () => {
    const info = (mono: boolean, dark: boolean) => ({
        color: true,
        mono,
        dark,
        colors: [],
    })
    // No airline has other tails yet, and the bundled types don't know them
    const jetblue = fake({
        name: 'JetBlue Airways',
        slug: 'jetblue-airways',
        assets: { icon: info(false, false), tail: info(true, false) },
        tails: [
            { name: 'Dots', slug: 'dots', assets: { tail: info(true, true) } },
            {
                name: 'Bars',
                slug: 'bars',
                assets: { tail: info(false, false) },
            },
        ],
    } as Partial<Airline>)

    it("lists each one's files after the airline's own, in its order", () => {
        setDataVersion()
        assert.deepEqual(
            getAssetTiles(jetblue).map((tile) => [tile.url, tile.tail?.slug]),
            [
                [`${CDN}/airlines/jetblue-airways/icon.svg`, undefined],
                [`${CDN}/airlines/jetblue-airways/tail.svg`, undefined],
                [`${CDN}/airlines/jetblue-airways/tail-mono.svg`, undefined],
                [`${CDN}/airlines/jetblue-airways/tails/dots/tail.svg`, 'dots'],
                [
                    `${CDN}/airlines/jetblue-airways/tails/dots/tail-mono.svg`,
                    'dots',
                ],
                [
                    `${CDN}/airlines/jetblue-airways/tails/dots/tail-dark.svg`,
                    'dots',
                ],
                [`${CDN}/airlines/jetblue-airways/tails/bars/tail.svg`, 'bars'],
            ],
        )
    })

    it('gives each one a row of its own, named after it', () => {
        const tiles = getAssetTiles(jetblue)
        assert.deepEqual(
            [...new Set(tiles.map(rowKey))],
            ['icon', 'tail', 'tail/dots', 'tail/bars'],
        )
        assert.equal(rowLabel(tiles[1]), 'tail')
        assert.equal(rowLabel(tiles[3]), 'tail (Dots)')
    })

    it('names their layers with the tail', () => {
        const tiles = getAssetTiles(jetblue)
        assert.equal(
            layerName(jetblue, tiles[3]),
            'JetBlue Airways tail (Dots)',
        )
        assert.equal(
            layerName(jetblue, tiles[4]),
            'JetBlue Airways tail (Dots, mono)',
        )
        assert.equal(layerName(jetblue, tiles[1]), 'JetBlue Airways tail')
    })

    it('leaves them out of older marks, and has none without them', () => {
        const air = { ...jetblue, history: [{ since: 2009, assets: {} }] }
        assert.deepEqual(getAssetTiles(air, earlierMarks(air)[0]), [])
        assert.deepEqual(otherTails(fake({})), [])
    })
})

describe('markTitle', () => {
    const trinity = { name: 'Trinity Airways' } as Airline
    it('gives the years an older mark was used, with a former name', () => {
        assert.equal(
            markTitle(trinity, {
                since: 2010,
                until: 2026,
                name: "T'way Air",
                assets: {},
            }),
            "T'way Air · 2010–2026",
        )
        assert.equal(
            markTitle(trinity, {
                since: 2010,
                until: 2026,
                name: 'Trinity Airways',
                assets: {},
            }),
            '2010–2026',
        )
    })

    it('falls back to the year it came in for older releases', () => {
        assert.equal(
            markTitle(trinity, { since: 2010, assets: {} }),
            'Introduced 2010',
        )
    })
})

describe('searchAirlines by "cargo"', () => {
    it('finds a cargo airline without the word in its name, after name matches', () => {
        const list = [
            fake({
                name: 'Express Freight',
                slug: 'express-freight',
                iata: 'E1',
                cargo: true,
            }),
            fake({ name: 'Cargo Wings', slug: 'cargo-wings', iata: 'C1' }),
            fake({ name: 'Passenger Air', slug: 'passenger-air', iata: 'P1' }),
        ]
        for (const query of ['Cargo', 'carg']) {
            assert.deepEqual(names(searchAirlines(list, query)), [
                'Cargo Wings',
                'Express Freight',
            ])
        }
    })

    it('lists every cargo airline in the catalog', () => {
        const cargo = airlines.filter((a) => a.cargo)
        assert.ok(cargo.length > 0)
        const found = searchAirlines(airlines, 'cargo')
        assert.ok(cargo.every((a) => found.includes(a)))
    })
})

describe('searchAirlines by former name', () => {
    it("finds Trinity Airways by T'way Air, after current-name matches", () => {
        assert.equal(
            searchAirlines(airlines, "t'way")[0]?.name,
            'Trinity Airways',
        )
    })
})

describe('alliances', () => {
    const alliances = listAlliances()
    const ally = (overrides: Partial<Alliance>): Alliance => ({
        // Any alliance name: each test sets the one it needs
        name: 'Star Alliance',
        slug: 'test-alliance',
        assets: {},
        ...overrides,
    })
    const skyteam = ally({
        name: 'SkyTeam',
        slug: 'skyteam',
        founded: 2000,
        assets: {
            icon: { color: true, mono: true, dark: false, colors: ['#1a3576'] },
            logo: { color: true, mono: false, dark: false, colors: [] },
        },
    })

    it('loads alliances.json from the same release as the airlines', () => {
        const cdn = 'https://cdn.jsdelivr.net/npm/soaring-symbols'
        assert.equal(
            alliancesUrl(release(0)),
            `${cdn}@${release(0)}/dist/alliances.json`,
        )
        assert.equal(
            alliancesUrl(undefined),
            `${cdn}@${DATA_LINE}/dist/alliances.json`,
        )
    })

    it('accepts an alliance list, alliances without marks included', () => {
        assert.equal(isAllianceList(alliances), true)
        assert.equal(isAllianceList([ally({})]), true)
        for (const bad of [[], {}, null, [{ name: 'X' }], [{ slug: 'x' }]]) {
            assert.equal(isAllianceList(bad), false, JSON.stringify(bad))
        }
    })

    it('tells airlines and alliances apart', () => {
        assert.equal(isAirline(fake({})), true)
        assert.equal(isAirline(skyteam), false)
    })

    it('gives an alliance icon tiles first, from alliances/, and no tail', () => {
        setDataVersion()
        assert.deepEqual(
            getAssetTiles(skyteam).map((t) => [t.variant, t.url]),
            [
                ['icon', `${CDN}/alliances/skyteam/icon.svg`],
                ['icon-mono', `${CDN}/alliances/skyteam/icon-mono.svg`],
                ['logo', `${CDN}/alliances/skyteam/logo.svg`],
            ],
        )
        assert.equal(thumbnailUrl(skyteam), `${CDN}/alliances/skyteam/icon.svg`)
        assert.equal(
            assetUrl(skyteam, 'icon', { since: 1999, assets: {} }),
            `${CDN}/alliances/skyteam/history/1999/icon.svg`,
        )
        assert.equal(thumbnailUrl(ally({})), undefined)
    })

    it('names an inserted alliance mark after the alliance', () => {
        const [icon, mono] = getAssetTiles(skyteam)
        assert.equal(layerName(skyteam, icon!), 'SkyTeam icon')
        assert.equal(layerName(skyteam, mono!), 'SkyTeam icon (mono)')
    })

    it('searches only alliances with marks, best match first', () => {
        const value = ally({
            name: 'Value Alliance',
            slug: 'value-alliance',
            defunct: true,
            assets: skyteam.assets,
        })
        const star = ally({
            name: 'Star Alliance',
            slug: 'star-alliance',
            assets: skyteam.assets,
        })
        const bare = ally({ name: 'Vanilla Alliance', slug: 'vanilla' })
        const list = [skyteam, star, value, bare]
        assert.deepEqual(names(searchAlliances(list, '')), [
            'SkyTeam',
            'Star Alliance',
            'Value Alliance',
        ])
        assert.deepEqual(names(searchAlliances(list, 'alli')), [
            'Star Alliance',
            'Value Alliance',
        ])
        assert.deepEqual(names(searchAlliances(list, 'sky')), ['SkyTeam'])
        assert.deepEqual(searchAlliances(list, 'vanilla'), [])
        assert.equal(hasMarks(bare), false)
    })

    it('lists the bundled alliances that have marks', () => {
        const withMarks = names(searchAlliances(alliances, ''))
        assert.ok(withMarks.includes('SkyTeam'), withMarks.join(', '))
        assert.ok(!withMarks.includes('Vanilla Alliance'))
    })

    it('describes an alliance with its years', () => {
        assert.equal(allianceLabel(skyteam), 'Airline alliance · 2000')
        assert.equal(
            allianceLabel(ally({ founded: 2016, ceased: 2023, defunct: true })),
            'Airline alliance · 2016–2023 · Disbanded',
        )
        assert.equal(allianceLabel(ally({})), 'Airline alliance')
    })
})
