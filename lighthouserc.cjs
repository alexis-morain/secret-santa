// Lighthouse au-dessus de 95 sur les quatre axes (exigence « Qualité » du plan).
module.exports = {
  ci: {
    collect: {
      staticDistDir: './dist',
      url: [
        'http://localhost/secretsanta/',
        'http://localhost/secretsanta/en/',
        // Écrans du mode inscription qui ne demandent pas de serveur pour s'afficher.
        'http://localhost/secretsanta/#inscription',
        `http://localhost/secretsanta/#g.${'A'.repeat(22)}.${'B'.repeat(43)}`,
        // Page « Avec un assistant IA » (chargée à la demande).
        'http://localhost/secretsanta/#assistant-ia',
      ],
      numberOfRuns: 5,
      settings: { chromeFlags: '--no-sandbox --headless=new --disable-dev-shm-usage' },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
        'categories:accessibility': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
        'categories:best-practices': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
        'categories:seo': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
      },
    },
    upload: { target: 'filesystem', outputDir: './.lighthouseci-rapports' },
  },
}
