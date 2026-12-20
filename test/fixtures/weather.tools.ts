// A fuller example: JSDoc, @example, a union, an optional field, a nested type and a JSDoc constraint.

/**
 * Current weather for a city.
 * @example Is it raining in Lisbon?
 */
export interface GetWeatherArgs {
  /** The city name */
  city: string
  /** Temperature units */
  units?: 'c' | 'f'
  /**
   * Days of forecast
   * @minimum 1
   */
  days: number
  near?: Place
}

interface Place {
  lat: number
  lng: number
}

// Not an args type: no schema is made for it.
export type WeatherReport = { temp: number }
