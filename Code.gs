function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Один луч')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
