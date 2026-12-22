import {defineArrayMember, defineField, defineType} from 'sanity'
import {orderRankField, orderRankOrdering} from '@sanity/orderable-document-list'

const choices = (options) => options.map(([value, title]) => ({value, title}))
const reference = (name, title, type, weak = false) =>
  defineField({name, title, type: 'reference', to: [{type}], weak})
const strings = (name, title, rows = false) =>
  defineField({name, title, type: 'array', of: [{type: rows ? 'text' : 'string'}]})
const integer = (name, title, min, max, description) =>
  defineField({name, title, description, type: 'number', validation: (rule) => rule.integer().min(min).max(max)})
const photo = (name, title, description) =>
  defineField({name, title, description, type: 'image', options: {hotspot: true}, fields: [
    defineField({name: 'alt', title: 'Alternatieve tekst', type: 'string'}),
  ]})

const media = defineType({
  name: 'portfolioMedia',
  title: 'Beeld of video',
  type: 'object',
  fields: [
    defineField({name: 'kind', title: 'Type', type: 'string', initialValue: 'image',
      options: {layout: 'radio', list: choices([['image', 'Beeld'], ['video', 'Video']])},
      validation: (rule) => rule.required()}),
    {...photo('image', 'Beeld / videoposter', 'Gebruik de uitsnede-tool voor afbeeldingen. Een videoposter is optioneel.'),
      validation: (rule) => rule.custom((value, context) =>
        context.parent?.kind === 'image' && !value?.asset ? 'Upload een afbeelding.' : true)},
    defineField({name: 'video', title: 'MP4-video', type: 'file', hidden: ({parent}) => parent?.kind !== 'video',
      options: {accept: 'video/mp4,.mp4'},
      validation: (rule) => rule.custom((value, context) => {
        if (context.parent?.kind !== 'video') return true
        return value?.asset?._ref?.endsWith('-mp4') ? true : 'Upload een MP4-bestand.'
      })}),
    defineField({name: 'title', title: 'Naam in Studio', type: 'string'}),
    defineField({name: 'frame', title: 'Raster en uitsnede', type: 'portfolioFrame', options: {collapsible: true, collapsed: true},
      hidden: ({path}) => path[0] === 'gallery'}),
    defineField({name: 'legacySize', type: 'array', of: [{type: 'number'}], hidden: true}),
  ],
  preview: {
    select: {title: 'title', alt: 'image.alt', media: 'image', kind: 'kind', format: 'frame.format'},
    prepare: ({title, alt, media, kind, format}) => ({title: title || alt || (kind === 'video' ? 'Video' : 'Beeld'), subtitle: format, media}),
  },
})

const frame = defineType({
  name: 'portfolioFrame',
  title: 'Rastervak',
  type: 'object',
  fields: [
    defineField({name: 'format', title: 'Formaat', type: 'string', initialValue: 'medium',
      options: {list: choices([['large', 'Groot'], ['medium', 'Middel'], ['small', 'Klein'], ['custom', 'Eigen formaat']])}}),
    defineField({name: 'orientation', title: 'Oriëntatie', type: 'string',
      options: {list: choices([['auto', 'Afbeelding volgen'], ['landscape', 'Liggend'], ['portrait', 'Staand']])}}),
    {...integer('width', 'Breedte · kolommen', 1, 24, 'Het detailraster telt 24 kolommen.'),
      hidden: ({parent}) => parent?.format !== 'custom'},
    {...integer('height', 'Hoogte · rastereenheden', 1, 48, 'Laat leeg om de beeldverhouding of het oorspronkelijke beeld te volgen.'),
      hidden: ({parent}) => parent?.format !== 'custom'},
    defineField({name: 'ratio', title: 'Beeldverhouding', type: 'string',
      description: 'Bijvoorbeeld 16:9, 4:5 of 1:1. Hoogte krijgt voorrang als beide ingevuld zijn.',
      hidden: ({parent}) => parent?.format !== 'custom',
      validation: (rule) => rule.regex(/^[1-9]\d{0,2}:[1-9]\d{0,2}$/)}),
    defineField({name: 'alignment', title: 'Uitlijning', type: 'string', initialValue: 'center',
      options: {list: choices([['left', 'Links'], ['inset-left', 'Links ingesprongen'], ['center', 'Midden'], ['right', 'Rechts'], ['inset-right', 'Rechts ingesprongen']])}}),
    integer('column', 'Eigen startkolom', 1, 24, 'Leeg volgt de uitlijning.'),
    integer('top', 'Inspringing vanaf boven', 0, 24, 'Extra witruimte boven dit beeld binnen de rij.'),
    defineField({name: 'fit', title: 'Weergave in het kader', type: 'string',
      options: {list: choices([['cover', 'Vullen / uitsnijden'], ['contain', 'Volledig in beeld'], ['framed', 'Volledig in beeld met licht kader']])}}),
    integer('focalX', 'Focus horizontaal (%)', 0, 100, 'Leeg volgt de focus uit de afbeeldingseditor.'),
    integer('focalY', 'Focus verticaal (%)', 0, 100),
  ],
})

const row = defineType({
  name: 'portfolioRow',
  title: 'Beeldrij',
  type: 'object',
  fields: [
    defineField({name: 'label', title: 'Naam van de rij', type: 'string'}),
    defineField({name: 'hidden', title: 'Rij verbergen', type: 'boolean', initialValue: false}),
    defineField({name: 'booklet', title: 'Opnemen in het boekje', type: 'boolean',
      description: 'Toont de beelden in het doorbladerbare boekje onderaan de projectpagina.',
      validation: (rule) => rule.custom((value, context) => !value || !context.parent?.items?.some((item) => item.kind === 'video') || 'Gebruik alleen afbeeldingen in het boekje.')}),
    defineField({name: 'bookletCaption', title: 'Bijschrift bij het boekje', type: 'string',
      description: 'Het eerste ingevulde bijschrift verschijnt boven het boekje.', hidden: ({parent}) => parent?.booklet !== true}),
    defineField({name: 'items', title: 'Beelden en video’s', type: 'array', of: [{type: 'portfolioMedia'}],
      description: 'Versleep de beelden. Kaders die elkaar zouden bedekken, gaan naar een volgende rasterrij.',
      validation: (rule) => rule.required().min(1).max(6)}),
    integer('spaceBefore', 'Witruimte boven · rastereenheden', 0, 48),
    integer('spaceAfter', 'Witruimte onder · rastereenheden', 0, 48, 'Leeg gebruikt de standaardafstand van 2.'),
  ],
  preview: {
    select: {title: 'label', media: 'items.0.image', hidden: 'hidden', items: 'items'},
    prepare: ({title, media, hidden, items}) => ({title: title || 'Beeldrij', subtitle: hidden ? 'Verborgen' : `${items?.length || 0} beeld(en)`, media}),
  },
})

const textRow = defineType({
  name: 'portfolioTextRow',
  title: 'Tekstblok',
  type: 'object',
  fields: [
    defineField({name: 'heading', title: 'Tussenkop', type: 'string'}),
    defineField({name: 'text', title: 'Tekst', type: 'text', rows: 5, validation: (rule) => rule.required()}),
    defineField({name: 'hidden', title: 'Tekstblok verbergen', type: 'boolean', initialValue: false}),
    integer('width', 'Breedte · kolommen', 1, 24, 'Standaard 14. Op kleine schermen gebruikt tekst de volledige breedte.'),
    integer('column', 'Startkolom', 1, 24),
    integer('spaceBefore', 'Witruimte boven · rastereenheden', 0, 48),
    integer('spaceAfter', 'Witruimte onder · rastereenheden', 0, 48),
  ],
  preview: {select: {title: 'heading', subtitle: 'text'}, prepare: ({title, subtitle}) => ({title: title || 'Tekstblok', subtitle})},
})

const coverStyle = defineType({
  name: 'portfolioCoverStyle',
  title: 'Beelduitsnede',
  type: 'object',
  fields: [
    defineField({name: 'ratio', title: 'Beeldverhouding', type: 'string', description: 'Bijvoorbeeld 4:5 of 16:9.',
      validation: (rule) => rule.regex(/^[1-9]\d{0,2}:[1-9]\d{0,2}$/)}),
    defineField({name: 'fit', title: 'Kader vullen of volledig tonen', type: 'string',
      options: {list: choices([['cover', 'Vullen'], ['contain', 'Volledig tonen']])}}),
    integer('focalX', 'Focus horizontaal (%)', 0, 100),
    integer('focalY', 'Focus verticaal (%)', 0, 100),
  ],
})

const project = defineType({
  name: 'portfolioProject',
  title: 'Project',
  type: 'document',
  orderings: [orderRankOrdering],
  groups: [
    {name: 'general', title: 'Gegevens', default: true},
    {name: 'cover', title: 'Omslag'},
    {name: 'layout', title: 'Projectpagina'},
    {name: 'gallery', title: 'Galerij'},
    {name: 'notes', title: 'Extra gegevens'},
  ],
  initialValue: {presentation: 'detail', hidden: false},
  validation: (rule) => rule.custom((document) => {
    const publishedId = document?._id?.replace(/^(drafts\.|versions\.[^.]+\.)/, '')
    if (!publishedId || publishedId.includes('.')) return true
    const containsHiddenContent = document.hidden || document.layout?.some((row) => row.hidden)
    return containsHiddenContent
      ? 'Houd dit project als concept om verborgen gegevens buiten de openbare Sanity-API te houden.'
      : true
  }),
  fields: [
    orderRankField({type: 'portfolioProject'}),
    defineField({name: 'title', title: 'Titel', type: 'string', group: 'general', validation: (rule) => rule.required()}),
    defineField({name: 'slug', title: 'Adres van het project', type: 'slug', group: 'general',
      description: 'Klik op Generate bij een nieuw project. Laat dit na publicatie staan om bestaande links te behouden.',
      options: {source: 'title', maxLength: 96}, validation: (rule) => rule.required()}),
    defineField({name: 'year', title: 'Jaar', type: 'string', group: 'general'}),
    {...reference('category', 'Categorie', 'portfolioCategory'), group: 'general', validation: (rule) => rule.required()},
    defineField({name: 'presentation', title: 'Weergave op de site', type: 'string', group: 'general',
      options: {layout: 'radio', list: choices([['detail', 'Eigen projectpagina'], ['gallery', 'Galerij in een venster'], ['single', 'Losstaand beeld of video']])},
      validation: (rule) => rule.required()}),
    defineField({name: 'hidden', title: 'Verbergen op de site', type: 'boolean', group: 'general',
      description: 'Publiceer deze instelling om het project uit de site te halen. Bij een openbare dataset kan je voor vertrouwelijke projectgegevens ook unpublish gebruiken.'}),
    defineField({name: 'hideFromWork', title: 'Verbergen in Work', type: 'boolean', group: 'general',
      description: 'Verbergt het project in het Work-overzicht. De detailpagina blijft bereikbaar via directe links.',
      hidden: ({document}) => document?.presentation !== 'detail'}),
    defineField({name: 'description', title: 'Korte beschrijving', type: 'text', rows: 3, group: 'general'}),
    defineField({name: 'projectText', title: 'Inleiding op de projectpagina', type: 'text', rows: 5, group: 'general'}),
    defineField({name: 'role', title: 'Rol of discipline', type: 'string', group: 'general'}),
    defineField({name: 'client', title: 'Opdrachtgever of samenwerking', type: 'string', group: 'general'}),
    {...photo('cover', 'Omslag', 'Gebruikt op de startpagina en in het overzicht.'), group: 'cover'},
    {...photo('overviewCover', 'Afwijkende omslag voor het overzicht'), group: 'cover'},
    defineField({name: 'homeStyle', title: 'Kader op de startpagina', type: 'portfolioCoverStyle', group: 'cover'}),
    defineField({name: 'workStyle', title: 'Kader in het overzicht', type: 'portfolioCoverStyle', group: 'cover'}),
    defineField({name: 'coverVideo', title: 'Losstaande MP4-video', type: 'file', group: 'cover',
      description: 'De omslag wordt de poster van deze video.', options: {accept: 'video/mp4,.mp4'},
      validation: (rule) => rule.custom((value) => !value?.asset || value.asset._ref.endsWith('-mp4') || 'Upload een MP4-bestand.')}),
    defineField({name: 'layout', title: 'Compositie', type: 'array', group: 'layout',
      description: 'Voeg beeldrijen en tekst toe en versleep de blokken. Verberg desgewenst een rij zonder die te verwijderen.',
      of: [defineArrayMember({type: 'portfolioRow'}), defineArrayMember({type: 'portfolioTextRow'})]}),
    defineField({name: 'gallery', title: 'Inhoud voor weergave als galerij', type: 'array', group: 'gallery',
      description: 'Versleep items voor een andere volgorde. Zonder items gebruikt de galerij de zichtbare projectrijen of de omslag.',
      of: [defineArrayMember({type: 'portfolioMedia'})]}),
    {...strings('tags', 'Trefwoorden'), group: 'notes'},
    {...strings('standfirst', 'Oorspronkelijke samenvatting'), group: 'notes'},
    defineField({name: 'originalType', title: 'Oorspronkelijk type', type: 'string', group: 'notes'}),
    defineField({name: 'detailIntro', title: 'Oorspronkelijke inleiding', type: 'text', group: 'notes'}),
    defineField({name: 'detailNote', title: 'Oorspronkelijke notitie', type: 'text', group: 'notes'}),
    ...[
      ['homeThumbnail', 'image'], ['overviewThumbnail', 'image'],
      ['importedCoverId', 'string'], ['importedOverviewId', 'string'],
      ['overviewSize', 'array'], ['legacyPreviewSize', 'array'],
    ].map(([name, type]) => defineField({name, type, hidden: true, ...(type === 'array' ? {of: [{type: 'number'}]} : {})})),
  ],
  preview: {
    select: {title: 'title', media: 'cover', year: 'year', category: 'category.title', hidden: 'hidden'},
    prepare: ({title, media, year, category, hidden}) => ({title, media, subtitle: [hidden && 'Verborgen', category, year].filter(Boolean).join(' · ')}),
  },
})

const category = defineType({
  name: 'portfolioCategory',
  title: 'Categorie',
  type: 'document',
  fields: [
    defineField({name: 'title', title: 'Naam', type: 'string', validation: (rule) => rule.required()}),
    defineField({name: 'photography', type: 'boolean', hidden: true}),
  ],
})

const settings = defineType({
  name: 'portfolioSettings',
  title: 'Homepage en contact',
  type: 'document',
  fields: [
    defineField({name: 'siteName', title: 'Naam op de site', type: 'string'}),
    defineField({name: 'copyright', title: 'Copyrightregel', type: 'string'}),
    defineField({name: 'email', title: 'E-mailadres', type: 'email'}),
    defineField({name: 'instagram', title: 'Instagram-link', type: 'url', validation: (rule) => rule.uri({scheme: ['https']})}),
    {...reference('homeLead', 'Startpagina · groot links', 'portfolioProject', true)},
    {...reference('homePortrait', 'Startpagina · staand rechts', 'portfolioProject', true)},
    {...reference('homeStudio', 'Startpagina · onderaan', 'portfolioProject', true)},
    {...strings('workOrder', 'Volgorde in Work'), hidden: true},
    strings('experience', 'Experience'),
    strings('education', 'Education'),
    defineField({name: 'exhibitions', title: 'Exhibitions', type: 'array', of: [{
      type: 'object', fields: [
        defineField({name: 'title', title: 'Naam', type: 'string', validation: (rule) => rule.required()}),
        reference('project', 'Link naar projectpagina', 'portfolioProject', true),
      ],
    }]}),
  ],
})

export const schemaTypes = [project, category, settings, media, frame, row, textRow, coverStyle]
