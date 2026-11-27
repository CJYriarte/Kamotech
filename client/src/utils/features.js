// Feature switches.
//
// Promotions are hidden for now: the client has not confirmed whether the website
// needs its own promotions (the website's "promo" is the packages themselves).
// Set this to true to bring everything back. Nothing was deleted.
export const PROMOTIONS_ENABLED = false;



// Tour guides are hidden for now: the new use case diagrams only have Customer, CSR and Admin,
// and the client has not confirmed that tour guides are needed.
// Set this to true to bring back the "Tour guide" dropdown and the "My Tours" link.
// Nothing was deleted: the assigned_guide_id column and the My Tours page are still there.
export const TOUR_GUIDES_ENABLED = false;