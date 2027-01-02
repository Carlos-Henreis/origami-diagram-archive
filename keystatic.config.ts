import { config, fields, collection } from '@keystatic/core';

export default config({
  storage: {
    kind: 'github',
    repo: 'Carlos-Henreis/origami-diagram-archive',
    //kind: 'local'
  },
  collections: {
    diagrams: collection({
      label: 'Diagrams',
      slugField: 'title',
      path: 'src/content/diagrams/*',
      schema: {
        title: fields.slug({ name: { label: "Title" } }),

        seoTitle: fields.text({
          label: 'Google Title',
          description: 'Title shown in Google results and in the browser tab, up to 60 characters. Leave empty to use the Title. It does not change the page heading or the address.'
        }),

        originalAuthor: fields.text({
          label: 'Original Author'
        }),

        shortDescription: fields.text({
          label: 'Short Description'
        }),

        updatedAt: fields.datetime({
          label: 'Last Updated',
          defaultValue: {
            kind: 'now'
          }
        }),

        coverImage: fields.image({
          label: 'Cover Image',
          directory: 'public/images',
          publicPath: '/images'
        }),

        coverImageAlt: fields.text({
          label: 'Cover Image Alt Text',
        }),

        pdf: fields.file({
          label: 'Diagram PDF',
          directory: 'public/pdfs',
          publicPath: '/pdfs'
        }),

        animation: fields.file({
          label: 'Animation',
          description: 'Folding steps file (.yaml). Leave empty if the model has no 3D animation.',
          directory: 'src/content/animations',
          publicPath: '/animations'
        }),

        description: fields.markdoc({
          label: 'Full Description',
          options: {
            image: {
              directory: 'public/diagram-images',
              publicPath: '/diagram-images'
            }
          }
        })
      }
    })
  }
});
