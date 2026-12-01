import { config, collection, singleton, fields } from '@keystatic/core';

export default config({
  storage: {
    kind: 'local',
  },
  ui: {
    brand: {
      name: 'Bobis Marbella · Panel Editorial',
    },
  },
  singletons: {
    siteSettings: singleton({
      label: 'Ajustes Generales y Contacto',
      path: 'src/content/singletons/site-settings',
      format: { data: 'json' },
      schema: {
        brandName: fields.text({
          label: 'Nombre comercial de la inmobiliaria',
          description: 'Aparece en el pie de página, etiquetas SEO y datos estructurados',
          validation: { isRequired: true, length: { min: 2, max: 80 } },
        }),
        domain: fields.text({
          label: 'Dominio principal de la web',
          description: 'Ejemplo: https://www.bobismarbella.com (sin barra final)',
          validation: { isRequired: true },
        }),
        taglineEs: fields.text({
          label: 'Eslogan principal (Español)',
          description: 'Frase corta que resume la especialidad de Bobis Marbella',
          multiline: true,
        }),
        taglineEn: fields.text({
          label: 'Eslogan principal (Inglés)',
          description: 'Traducción al inglés del eslogan comercial',
          multiline: true,
        }),
        address: fields.text({
          label: 'Dirección física de la oficina',
          description: 'Dirección completa para Google Maps y Schema.org',
          validation: { isRequired: true },
        }),
        phoneOffice: fields.text({
          label: 'Teléfono de oficina',
          description: 'Formato internacional, ej: +34 952 775 793',
          validation: { isRequired: true },
        }),
        whatsappNumber: fields.text({
          label: 'Número de WhatsApp (solo dígitos con prefijo)',
          description: 'Ejemplo: 34952775793 — se usa para abrir chat directo desde cada propiedad',
        }),
        emailSales: fields.text({
          label: 'Correo de Ventas',
          description: 'Email donde llegan las consultas de compra y tasación',
          validation: { isRequired: true },
        }),
        emailRentals: fields.text({
          label: 'Correo de Alquileres',
          description: 'Email específico para la sección de Alquileres',
        }),
        instagramUrl: fields.text({ label: 'Enlace a Instagram' }),
        facebookUrl: fields.text({ label: 'Enlace a Facebook' }),
      },
    }),

    home: singleton({
      label: 'Portada (Home Ventas)',
      path: 'src/content/singletons/home',
      format: { data: 'json' },
      schema: {
        seo: fields.object(
          {
            titleEs: fields.text({
              label: 'Título para Google (Español · máx. 60 car.)',
              validation: { isRequired: true, length: { min: 10, max: 60 } },
            }),
            descriptionEs: fields.text({
              label: 'Descripción para Google (Español · máx. 160 car.)',
              multiline: true,
              validation: { isRequired: true, length: { min: 50, max: 160 } },
            }),
            titleEn: fields.text({
              label: 'Título para Google (Inglés · máx. 60 car.)',
              validation: { isRequired: true, length: { min: 10, max: 60 } },
            }),
            descriptionEn: fields.text({
              label: 'Descripción para Google (Inglés · máx. 160 car.)',
              multiline: true,
              validation: { isRequired: true, length: { min: 50, max: 160 } },
            }),
          },
          { label: 'SEO de la Portada' }
        ),
        hero: fields.object(
          {
            kickerEs: fields.text({ label: 'Etiqueta superior del Hero (Español)' }),
            kickerEn: fields.text({ label: 'Etiqueta superior del Hero (Inglés)' }),
            headlineEs: fields.text({
              label: 'Titular principal de la portada · H1 (Español)',
              validation: { isRequired: true },
            }),
            headlineEn: fields.text({
              label: 'Titular principal de la portada · H1 (Inglés)',
              validation: { isRequired: true },
            }),
            subheadlineEs: fields.text({
              label: 'Subtítulo explicativo (Español)',
              multiline: true,
            }),
            subheadlineEn: fields.text({
              label: 'Subtítulo explicativo (Inglés)',
              multiline: true,
            }),
          },
          { label: 'Cabecera Principal (Hero)' }
        ),
      },
    }),

    rentalsPage: singleton({
      label: 'Página de Alquileres',
      path: 'src/content/singletons/rentals-page',
      format: { data: 'json' },
      schema: {
        titleEs: fields.text({ label: 'Titular H1 Alquileres (Español)', validation: { isRequired: true } }),
        titleEn: fields.text({ label: 'Titular H1 Alquileres (Inglés)', validation: { isRequired: true } }),
        subtitleEs: fields.text({ label: 'Subtítulo Alquileres (Español)', multiline: true }),
        subtitleEn: fields.text({ label: 'Subtítulo Alquileres (Inglés)', multiline: true }),
      },
    }),

    contactPage: singleton({
      label: 'Página de Contacto',
      path: 'src/content/singletons/contact-page',
      format: { data: 'json' },
      schema: {
        titleEs: fields.text({ label: 'Titular H1 Contacto (Español)', validation: { isRequired: true } }),
        titleEn: fields.text({ label: 'Titular H1 Contacto (Inglés)', validation: { isRequired: true } }),
        subtitleEs: fields.text({ label: 'Subtítulo Contacto (Español)', multiline: true }),
        subtitleEn: fields.text({ label: 'Subtítulo Contacto (Inglés)', multiline: true }),
      },
    }),
  },

  collections: {
    properties: collection({
      label: 'Propiedades en Venta',
      slugField: 'slug',
      path: 'src/content/properties/*',
      format: { data: 'json' },
      schema: {
        slug: fields.slug({
          name: {
            label: 'Identificador URL (slug)',
            description: 'En minúsculas y con guiones, ej: atico-primera-linea-marbella-centro',
          },
        }),
        refCode: fields.text({
          label: 'Referencia interna (ej. BM-104)',
          description: 'Código público de la propiedad para búsquedas y WhatsApp',
          validation: { isRequired: true, length: { min: 2, max: 40 } },
        }),
        source: fields.select({
          label: 'Origen de la propiedad',
          description: 'Las propiedades personales llevan la etiqueta dorada Destacada de Bobis; las de Resales aparecen en formato estándar.',
          options: [
            { label: 'Cartera Personal Bobis (Destacada)', value: 'personal' },
            { label: 'Red Resales Online (Estándar)', value: 'resales' },
          ],
          defaultValue: 'personal',
        }),
        sortOrder: fields.integer({
          label: 'Orden de aparición (1 = primera en portada y catálogo)',
          description: 'Número más bajo sale primero. Por defecto 100.',
          defaultValue: 100,
        }),
        isActive: fields.checkbox({
          label: 'Publicada en la web',
          defaultValue: true,
        }),
        featured: fields.checkbox({
          label: 'Destacada en portada',
          defaultValue: false,
        }),
        status: fields.select({
          label: 'Estado comercial',
          options: [
            { label: 'Disponible', value: 'available' },
            { label: 'Reservada', value: 'reserved' },
            { label: 'Vendida', value: 'sold' },
          ],
          defaultValue: 'available',
        }),
        priceEur: fields.integer({
          label: 'Precio de venta (€)',
          description: 'Escribe 0 si quieres mostrar "Consultar precio"',
          defaultValue: 0,
        }),
        propertyType: fields.select({
          label: 'Tipología',
          options: [
            { label: 'Apartamento / Piso', value: 'apartment' },
            { label: 'Estudio', value: 'studio' },
            { label: 'Ático / Ático-Dúplex', value: 'penthouse' },
            { label: 'Dúplex', value: 'duplex' },
            { label: 'Villa / Chalet', value: 'villa' },
            { label: 'Casa Adosada', value: 'townhouse' },
            { label: 'Local / Comercial', value: 'commercial' },
          ],
          defaultValue: 'apartment',
        }),
        zone: fields.text({
          label: 'Zona de Marbella',
          description: 'Ej: Primera Línea de Playa, Milla de Oro, Marbella Centro, Puerto Banús',
          defaultValue: 'Marbella Centro',
          validation: { isRequired: true },
        }),
        bedrooms: fields.integer({ label: 'Dormitorios', defaultValue: 2 }),
        bathrooms: fields.number({ label: 'Baños', defaultValue: 2 }),
        builtSqm: fields.integer({ label: 'Superficie construida (m²)', defaultValue: 0 }),
        terraceSqm: fields.integer({ label: 'Superficie de terraza (m²)', defaultValue: 0 }),
        plotSqm: fields.integer({ label: 'Superficie de parcela (m²)', defaultValue: 0 }),
        seaView: fields.checkbox({ label: 'Vistas al mar', defaultValue: false }),
        beachfront: fields.checkbox({ label: 'Primera línea de playa', defaultValue: false }),
        hasPool: fields.checkbox({ label: 'Piscina', defaultValue: false }),
        hasGarage: fields.checkbox({ label: 'Garaje / Plaza privada', defaultValue: false }),
        orientation: fields.text({ label: 'Orientación (ej. Sur, Suroeste)' }),
        energyRating: fields.text({ label: 'Certificado energético (ej. B, C, En trámite)' }),
        location: fields.object(
          {
            address: fields.text({ label: 'Dirección aproximada o edificio', defaultValue: 'Marbella, Málaga' }),
            latitude: fields.number({ label: 'Latitud GPS', defaultValue: 36.5099 }),
            longitude: fields.number({ label: 'Longitud GPS', defaultValue: -4.8862 }),
          },
          { label: 'Ubicación en Mapa' }
        ),
        contentEs: fields.object(
          {
            title: fields.text({
              label: 'Título comercial (Español)',
              validation: { isRequired: true, length: { min: 5, max: 140 } },
            }),
            summary: fields.text({
              label: 'Resumen breve para tarjeta y Google (Español)',
              multiline: true,
              validation: { length: { max: 260 } },
            }),
            description: fields.text({
              label: 'Descripción completa de la vivienda (Español)',
              multiline: true,
            }),
            features: fields.array(fields.text({ label: 'Característica' }), {
              label: 'Extras y calidades (Español)',
              itemLabel: (props) => props.value || 'Nueva característica',
            }),
          },
          { label: 'Contenido en Español' }
        ),
        contentEn: fields.object(
          {
            title: fields.text({
              label: 'Título comercial (Inglés)',
              validation: { isRequired: true, length: { min: 5, max: 140 } },
            }),
            summary: fields.text({
              label: 'Resumen breve para tarjeta y Google (Inglés)',
              multiline: true,
              validation: { length: { max: 260 } },
            }),
            description: fields.text({
              label: 'Descripción completa de la vivienda (Inglés)',
              multiline: true,
            }),
            features: fields.array(fields.text({ label: 'Feature' }), {
              label: 'Extras y calidades (Inglés)',
              itemLabel: (props) => props.value || 'New feature',
            }),
          },
          { label: 'Contenido en Inglés' }
        ),
        coverImage: fields.text({
          label: 'URL o ruta de la imagen de portada',
          description: 'Ejemplo: /images/properties/bm-101/01.webp',
        }),
        gallery: fields.array(fields.text({ label: 'Ruta de imagen' }), {
          label: 'Galería de fotos',
          itemLabel: (props) => props.value || 'Imagen',
        }),
        legacyWpUrl: fields.text({
          label: 'URL original en WordPress (para redirecciones SEO)',
        }),
      },
    }),

    faqs: collection({
      label: 'Preguntas Frecuentes (FAQ)',
      slugField: 'slug',
      path: 'src/content/faqs/*',
      format: { data: 'json' },
      schema: {
        slug: fields.slug({ name: { label: 'Identificador URL' } }),
        section: fields.select({
          label: 'Sección donde se muestra',
          options: [
            { label: 'Ventas (Portada)', value: 'sales' },
            { label: 'Alquileres', value: 'rentals' },
          ],
          defaultValue: 'sales',
        }),
        order: fields.integer({ label: 'Orden de aparición', defaultValue: 10 }),
        questionEs: fields.text({
          label: 'Pregunta (Español)',
          validation: { isRequired: true, length: { min: 5, max: 180 } },
        }),
        answerEs: fields.text({
          label: 'Respuesta (Español)',
          multiline: true,
          validation: { isRequired: true, length: { min: 20, max: 900 } },
        }),
        questionEn: fields.text({
          label: 'Pregunta (Inglés)',
          validation: { isRequired: true, length: { min: 5, max: 180 } },
        }),
        answerEn: fields.text({
          label: 'Respuesta (Inglés)',
          multiline: true,
          validation: { isRequired: true, length: { min: 20, max: 900 } },
        }),
      },
    }),
  },
});
