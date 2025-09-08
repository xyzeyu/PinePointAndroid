export type PlaceType = 'Accommodation' | 'Restaurant' | 'Cafe';

export type Place = {
  id: string;
  name: string;
  type: PlaceType;
  address?: string;
  lat?: number;
  lng?: number;
  google_rating?: number;
  google_reviews_snippet?: string;
  google_place_url?: string;
  website?: string;
  directions?: string;
  images?: string[];
  google_short_url?: string;
  maps_short_url?: string;
  google_maps_url?: string;
  google_place_id?: string;
  
   // NEW (for places where you want a name-based search instead of URLs)
  force_search?: boolean;   // if true, always use name search
  search_name?: string;     // optional custom query text
};

