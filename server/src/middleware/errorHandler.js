// =====================================================================
// errorHandler.js
// Dalawang "salo" sa dulo ng server:
//   1) notFound     -> kapag walang route na tumugma (404)
//   2) errorHandler -> kapag may pumalpak kahit saan
// Layunin: laging JSON at LIGTAS na mensahe ang ibabalik. Hindi ipapakita
// sa user ang stack trace, pangalan ng file, o laman ng database error.
// Ang totoong dahilan ay itinatala sa server console lang.
// =====================================================================


// Walang route na tumugma
export function notFound(req, res) {
  res.status(404).json({ error: 'Route not found' });
}


// Ang function na ito ay kailangang may 4 na parameter (err, req, res, next)
// para makilala ito ng Express bilang error handler.
export function errorHandler(err, req, res, next) {
  // Itala ang mensahe lang (hindi ang buong request, para walang private data)
  console.error('[server error]', err.message);

  // Kung nagsimula nang magpadala ng sagot, ipaubaya sa Express
  if (res.headersSent) {
    return next(err);
  }

  // Masyadong malaki ang ipinadalang data
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request is too large' });
  }

  // Sirang JSON ang ipinadala
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body' });
  }

  // Ang website na tumawag ay wala sa listahan ng CORS
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'This website is not allowed to use the server' });
  }

  res.status(500).json({ error: 'Something went wrong on the server' });
}
