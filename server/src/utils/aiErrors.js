// iisang lugar para sa sagot kapag pumalpak ang AI(Gemini).
// Hindi pinapakita sa user ang totoong error

export  function sendAiError(res, err, label) {
    console.error('[ai] ' + label + ':', err.message);

    // Naubos ang quota ng lahat ng Gemini keys para sa araw na ito 
    if (err.message && err.message.includes('daily quota')) {
        return re.status(503).json({
            error: 'The Ai assistant is busy right now. Please try again later.',
        });
    }
    return res.status(500).json({ error: 'The AI assistant could not answer right now'});
}