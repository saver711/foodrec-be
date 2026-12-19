import "../config/env.config"

import Blogger from "@models/blogger.model"
import Category from "@models/category.model"
import Location from "@models/location.model"
import { LocationsCriteria } from "@models/locations/locations-criteria.enum"
import Recommendation from "@models/recommendation.model"
import Restaurant from "@models/restaurant.model"
import connectDB from "@utils/db.util"
import { uploadFileToS3 } from "@utils/s3.util"
import mongoose, { Types } from "mongoose"

const CATEGORIES = ["Egyptian", "Street Food", "Grills", "Seafood", "Desserts", "Breakfast", "Vegetarian"]

const BLOGGERS = [
  { name: "Nour Eats Cairo", bio: "Hunting the best plates in Downtown Cairo, one koshary at a time.", image: "Egyptian_Food.jpg" },
  { name: "Karim Street Bites", bio: "Street food only: carts, hole-in-the-wall shops and late-night sandwiches.", image: "Shawarma_2.jpg" },
  { name: "Mariam Tastes Egypt", bio: "Home-style Egyptian cooking and the restaurants that get it right.", image: "Molokheya_and_rice_with_chiken,_Egypt_2012.JPG" },
  { name: "Youssef Grill Diaries", bio: "Kofta, kebab and everything that comes off charcoal.", image: "Lula_kebab_2.jpg" },
  { name: "Salma Sweet Tooth", bio: "Konafa, basbousa and om ali reviews from Cairo to Alexandria.", image: "Umm_Ali.JPG" },
  { name: "Omar Sea & Shore", bio: "Seafood trips along the Mediterranean coast.", image: "Spicy_fried_King_Prawns.jpg" }
]

const RESTAURANTS = [
  {
    name: "Abou Tarek",
    logo: "Egyptian_food_Koshary.jpg",
    locations: [{ name: "Downtown", address: "16 Maarouf St, Downtown, Cairo", latitude: 30.0503, longitude: 31.2394 }]
  },
  {
    name: "Koshary El Tahrir",
    logo: "Egyptian_Koshari.jpg",
    locations: [
      { name: "Bab El Louk", address: "Tahrir St, Bab El Louk, Cairo", latitude: 30.0446, longitude: 31.2387 },
      { name: "Dokki", address: "Tahrir St, Dokki, Giza", latitude: 30.0385, longitude: 31.2116 },
      { name: "Mohandessin", address: "Gameat El Dowal El Arabeya St, Mohandessin, Giza", latitude: 30.0566, longitude: 31.2009 }
    ]
  },
  {
    name: "Felfela",
    logo: "Breakfast_in_Cairo.jpg",
    locations: [{ name: "Downtown", address: "15 Hoda Shaarawy St, Downtown, Cairo", latitude: 30.0473, longitude: 31.24 }]
  },
  {
    name: "Zooba",
    logo: "Egyptian_meatloaf.jpg",
    locations: [
      { name: "Zamalek", address: "26th of July St, Zamalek, Cairo", latitude: 30.0621, longitude: 31.219 },
      { name: "New Cairo", address: "Point 90 Mall, New Cairo", latitude: 30.02, longitude: 31.493 }
    ]
  },
  {
    name: "Gad",
    logo: "Falafels_2.jpg",
    locations: [
      { name: "Mohandessin", address: "Shehab St, Mohandessin, Giza", latitude: 30.056, longitude: 31.205 },
      { name: "Heliopolis", address: "Al Ahram St, Heliopolis, Cairo", latitude: 30.0911, longitude: 31.322 }
    ]
  },
  {
    name: "Abou Shakra",
    logo: "Lula_kebab_2.jpg",
    locations: [{ name: "Qasr El Aini", address: "69 Qasr El Aini St, Garden City, Cairo", latitude: 30.0298, longitude: 31.2311 }]
  },
  {
    name: "El Abd Patisserie",
    logo: "Künefe.jpg",
    locations: [
      { name: "Talaat Harb", address: "25 Talaat Harb St, Downtown, Cairo", latitude: 30.0487, longitude: 31.2408 },
      { name: "26th of July", address: "26th of July St, Downtown, Cairo", latitude: 30.0545, longitude: 31.2405 }
    ]
  },
  {
    name: "Kadoura",
    logo: "Fish_Sayadieh.jpg",
    locations: [{ name: "Bahary", address: "33 Bairam El Tonsi St, Bahary, Alexandria", latitude: 31.2003, longitude: 29.8838 }]
  }
]

const RECOMMENDATIONS = [
  {
    mealName: "Abou Tarek Koshary",
    mealImages: ["Egyptian_food_Koshary.jpg"],
    mealDescription: "Rice, lentils, macaroni and chickpeas topped with crispy onions, tomato sauce and da'a garlic vinegar.",
    quote: "The crispy onions alone are worth the queue.",
    rating: 9,
    date: "2026-10-04",
    blogger: "Nour Eats Cairo",
    restaurant: "Abou Tarek",
    categories: ["Egyptian", "Street Food", "Vegetarian"]
  },
  {
    mealName: "Koshary El Tahrir Large Bowl",
    mealImages: ["Egyptian_Koshari.jpg"],
    mealDescription: "A large koshary bowl with extra chickpeas and spicy shatta on the side.",
    quote: "Cheap, fast and filling. Ask for extra da'a.",
    rating: 8,
    date: "2026-09-18",
    blogger: "Karim Street Bites",
    restaurant: "Koshary El Tahrir",
    categories: ["Egyptian", "Street Food", "Vegetarian"]
  },
  {
    mealName: "Felfela Ful & Taameya Breakfast",
    mealImages: ["Ful_medames_(arabic_meal).jpg", "Breakfast_in_Cairo.jpg"],
    mealDescription: "Ful medames with olive oil and cumin, fresh taameya, pickles and baladi bread.",
    quote: "The taameya is green inside and crunchy outside, exactly right.",
    rating: 8,
    date: "2026-08-22",
    blogger: "Mariam Tastes Egypt",
    restaurant: "Felfela",
    categories: ["Egyptian", "Breakfast", "Vegetarian"]
  },
  {
    mealName: "Felfela Molokhia with Rabbit",
    mealImages: ["Molokheya_Egypt,_2012.JPG"],
    mealDescription: "Molokhia with garlic ta'leya, served with roasted rabbit and white rice.",
    quote: "Tastes like a Friday lunch at my grandmother's.",
    rating: 9,
    date: "2026-07-30",
    blogger: "Mariam Tastes Egypt",
    restaurant: "Felfela",
    categories: ["Egyptian"]
  },
  {
    mealName: "Zooba Hawawshi",
    mealImages: ["Egyptian_meatloaf.jpg"],
    mealDescription: "Baladi bread stuffed with spiced minced beef, onions and peppers, baked until crisp.",
    quote: "A modern hawawshi that keeps the street flavour.",
    rating: 8,
    date: "2026-11-02",
    blogger: "Karim Street Bites",
    restaurant: "Zooba",
    categories: ["Street Food", "Grills"],
    locations: ["Zamalek"]
  },
  {
    mealName: "Gad Taameya Sandwich",
    mealImages: ["Falafels_2.jpg"],
    mealDescription: "Taameya in baladi bread with tahina, salad and pickled eggplant.",
    quote: "The classic morning sandwich, done right every time.",
    rating: 7,
    date: "2026-10-12",
    blogger: "Karim Street Bites",
    restaurant: "Gad",
    categories: ["Street Food", "Breakfast", "Vegetarian"]
  },
  {
    mealName: "Abou Shakra Mixed Grill",
    mealImages: ["Lula_kebab_2.jpg"],
    mealDescription: "Kofta, kebab and shish tawook off the charcoal, with tahina, salad and rice.",
    quote: "The kofta is juicy and properly smoky.",
    rating: 9,
    date: "2026-09-05",
    blogger: "Youssef Grill Diaries",
    restaurant: "Abou Shakra",
    categories: ["Egyptian", "Grills"]
  },
  {
    mealName: "El Abd Konafa with Cream",
    mealImages: ["Künefe.jpg"],
    mealDescription: "Crispy konafa filled with fresh cream and soaked in light syrup.",
    quote: "Buttery, crisp and not too sweet.",
    rating: 9,
    date: "2026-11-20",
    blogger: "Salma Sweet Tooth",
    restaurant: "El Abd Patisserie",
    categories: ["Desserts"],
    locations: ["Talaat Harb"]
  },
  {
    mealName: "El Abd Basbousa",
    mealImages: ["Basboosa.jpg"],
    mealDescription: "Semolina cake with coconut, soaked in syrup and topped with almonds.",
    quote: "Soft, moist and the almonds are toasted just enough.",
    rating: 8,
    date: "2026-10-28",
    blogger: "Salma Sweet Tooth",
    restaurant: "El Abd Patisserie",
    categories: ["Desserts"]
  },
  {
    mealName: "Kadoura Sayadeya Fish",
    mealImages: ["Fish_Sayadieh.jpg"],
    mealDescription: "Fresh fish of your choice baked over caramelised-onion sayadeya rice.",
    quote: "You pick the fish yourself, and it shows.",
    rating: 10,
    date: "2026-08-14",
    blogger: "Omar Sea & Shore",
    restaurant: "Kadoura",
    categories: ["Seafood", "Egyptian"]
  },
  {
    mealName: "Kadoura Grilled Shrimp",
    mealImages: ["Spicy_fried_King_Prawns.jpg"],
    mealDescription: "Shrimp grilled with garlic and cumin, served with tahina and salads.",
    quote: "Simple and fresh, straight from the morning catch.",
    rating: 9,
    date: "2026-08-14",
    blogger: "Omar Sea & Shore",
    restaurant: "Kadoura",
    categories: ["Seafood", "Grills"]
  }
]

const uploadImage = async (wikimediaFileName: string, folder: string) => {
  const response = await fetch(
    `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(wikimediaFileName)}?width=960`,
    { headers: { "User-Agent": "foodrec-seed/1.0" } }
  )
  if (!response.ok) throw new Error(`Downloading ${wikimediaFileName} failed with status ${response.status}`)
  return uploadFileToS3(
    {
      buffer: Buffer.from(await response.arrayBuffer()),
      originalname: wikimediaFileName.normalize("NFD").replace(/[^\w.-]/g, ""),
      mimetype: response.headers.get("content-type")!
    },
    folder
  )
}

const addMissingImages = async () => {
  const missing = { $in: [null, ""] }
  for (const { name, image } of BLOGGERS) {
    if (await Blogger.exists({ name, image: missing })) {
      await Blogger.updateOne({ name }, { image: await uploadImage(image, "bloggers") })
    }
  }
  for (const { name, logo } of RESTAURANTS) {
    if (await Restaurant.exists({ name, logo: missing })) {
      await Restaurant.updateOne({ name }, { logo: await uploadImage(logo, "restaurants") })
    }
  }
  for (const { mealName, mealImages } of RECOMMENDATIONS) {
    if (await Recommendation.exists({ mealName, mealImages: { $size: 0 } })) {
      const urls = await Promise.all(mealImages.map(fileName => uploadImage(fileName, "recommendations")))
      await Recommendation.updateOne({ mealName }, { mealImages: urls })
    }
  }
  console.log("Sample images are in place.")
}

const seed = async () => {
  await connectDB()
  if (await Blogger.exists({ name: BLOGGERS[0].name })) {
    console.log("Sample data already exists.")
  } else {
    const categories = await Promise.all(
      CATEGORIES.map(name => Category.findOneAndUpdate({ name }, { name }, { upsert: true, new: true }))
    )
    const categoryIds = new Map(categories.map(category => [category.name, category._id]))
    const bloggers = await Blogger.insertMany(BLOGGERS.map(({ name, bio }) => ({ name, bio })))
    const bloggerIds = new Map(bloggers.map(blogger => [blogger.name, blogger._id]))

    const restaurants = new Map<string, { id: Types.ObjectId; locationIds: Map<string, Types.ObjectId> }>()
    for (const { name, locations } of RESTAURANTS) {
      const restaurant = new Restaurant({ name, logo: "" })
      const savedLocations = await Location.insertMany(
        locations.map(({ name, address, latitude, longitude }) => ({
          name,
          address,
          googleMapsUrl: `https://www.google.com/maps?q=${latitude},${longitude}`,
          coordinates: { type: "Point", coordinates: [longitude, latitude] },
          restaurant: restaurant._id
        }))
      )
      restaurant.locations = savedLocations.map(location => location._id)
      await restaurant.save()
      restaurants.set(name, {
        id: restaurant._id,
        locationIds: new Map(savedLocations.map(location => [location.name, location._id]))
      })
    }

    for (const { blogger, restaurant: restaurantName, categories, locations, mealImages, ...meal } of RECOMMENDATIONS) {
      const restaurant = restaurants.get(restaurantName)!
      const locationIds = locations?.map(name => restaurant.locationIds.get(name)!) ?? []
      const recommendation = await Recommendation.create({
        ...meal,
        url: `https://example.com/foodrec/${meal.mealName.toLowerCase().replace(/ /g, "-")}`,
        blogger: bloggerIds.get(blogger),
        restaurant: restaurant.id,
        categories: categories.map(name => categoryIds.get(name)),
        locationsCriteria: locations ? LocationsCriteria.SPECIFIC_LOCATIONS : LocationsCriteria.ALL_LOCATIONS,
        locations: locationIds
      })
      const link = { $push: { recommendations: recommendation._id } }
      await Promise.all([
        Restaurant.updateOne({ _id: restaurant.id }, link),
        Blogger.updateOne({ _id: recommendation.blogger }, link),
        Category.updateMany({ _id: { $in: recommendation.categories } }, link),
        Location.updateMany(locations ? { _id: { $in: locationIds } } : { restaurant: restaurant.id }, link)
      ])
    }
    console.log(
      `Seeded ${CATEGORIES.length} categories, ${BLOGGERS.length} bloggers, ${RESTAURANTS.length} restaurants, ` +
        `${RESTAURANTS.flatMap(restaurant => restaurant.locations).length} locations and ${RECOMMENDATIONS.length} meals.`
    )
  }
  await addMissingImages()
  await mongoose.disconnect()
}

seed()
