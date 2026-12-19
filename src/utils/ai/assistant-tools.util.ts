import AppUser from "@models/app-user.model";
import Blogger from "@models/blogger.model";
import Category from "@models/category.model";
import Recommendation from "@models/recommendation.model";
import Restaurant from "@models/restaurant.model";
import mongoose from "mongoose";
import {
  AssistantNavigation,
  AssistantScreen,
  AssistantToolContext,
} from "./assistant-tools.types";
import { ToolCall, ToolDefinition } from "./llm.types";

const RESULTS_LIMIT = 8;

const assistantScreens: string[] = Object.values(AssistantScreen);

const modelsOfScreensNeedingId: Partial<
  Record<AssistantScreen, mongoose.Model<any>>
> = {
  [AssistantScreen.MEAL]: Recommendation,
  [AssistantScreen.RESTAURANT]: Restaurant,
  [AssistantScreen.BLOGGER]: Blogger,
};

const searchArgument = {
  type: "object",
  properties: { query: { type: "string", description: "Words to search for" } },
  required: ["query"],
};

export const assistantTools: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "search_meals",
      description:
        "Search meals by name, description or category (e.g. burger, koshari, desserts).",
      parameters: searchArgument,
    },
  },
  {
    type: "function",
    function: {
      name: "search_restaurants",
      description: "Search restaurants by name.",
      parameters: searchArgument,
    },
  },
  {
    type: "function",
    function: {
      name: "search_bloggers",
      description: "Search food bloggers by name or bio.",
      parameters: searchArgument,
    },
  },
  {
    type: "function",
    function: {
      name: "get_favorite_meals",
      description: "List the meals the current user saved as favorites.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "recommend_meals",
      description:
        "Recommend meals for the current user: top-rated meals from bloggers they follow that they haven't favorited, or top-rated meals overall when they follow nobody.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "navigate",
      description:
        "Open a screen in the app for the user. meal, restaurant and blogger need the id from a search result; meals, bloggers and explore (the map) need no id.",
      parameters: {
        type: "object",
        properties: {
          screen: { type: "string", enum: assistantScreens },
          id: { type: "string" },
        },
        required: ["screen"],
      },
    },
  },
];

const escapeRegex = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const findMeals = (filter: mongoose.FilterQuery<unknown>) =>
  Recommendation.find(filter)
    .sort({ rating: -1 })
    .limit(RESULTS_LIMIT)
    .populate<{ restaurant: { name: string }; blogger: { name: string } }>(
      "restaurant blogger",
      "name",
    )
    .then((meals) =>
      meals.map((meal) => ({
        id: meal._id,
        mealName: meal.mealName,
        rating: meal.rating,
        restaurant: meal.restaurant.name,
        blogger: meal.blogger.name,
      })),
    );

const searchMeals = async ({ query }: { query: string }) => {
  const pattern = new RegExp(escapeRegex(query), "i");
  const categories = await Category.find({ name: pattern }).select("_id");
  return findMeals({
    $or: [
      { mealName: pattern },
      { mealDescription: pattern },
      { categories: { $in: categories } },
    ],
  });
};

const searchRestaurants = async ({ query }: { query: string }) => {
  const restaurants = await Restaurant.find({
    name: new RegExp(escapeRegex(query), "i"),
  })
    .select("name")
    .limit(RESULTS_LIMIT);
  return restaurants.map((restaurant) => ({
    id: restaurant._id,
    name: restaurant.name,
  }));
};

const searchBloggers = async ({ query }: { query: string }) => {
  const pattern = new RegExp(escapeRegex(query), "i");
  const bloggers = await Blogger.find({
    $or: [{ name: pattern }, { bio: pattern }],
  })
    .select("name bio")
    .limit(RESULTS_LIMIT);
  return bloggers.map((blogger) => ({
    id: blogger._id,
    name: blogger.name,
    bio: blogger.bio,
  }));
};

const getFavoriteMeals = async (context: AssistantToolContext) => {
  const user = await AppUser.findById(context.userId).select("favorites");
  return findMeals({ _id: { $in: user!.favorites } });
};

const recommendMeals = async (context: AssistantToolContext) => {
  const user = await AppUser.findById(context.userId).select(
    "following favorites",
  );
  const notFavorited = { _id: { $nin: user!.favorites } };
  if (user!.following.length === 0) return findMeals(notFavorited);
  return findMeals({ ...notFavorited, blogger: { $in: user!.following } });
};

const navigate = async (
  navigation: AssistantNavigation,
  context: AssistantToolContext,
) => {
  if (!assistantScreens.includes(navigation.screen)) {
    return {
      error: `Unknown screen. Use one of: ${assistantScreens.join(", ")}`,
    };
  }
  const model = modelsOfScreensNeedingId[navigation.screen];
  if (model) {
    const exists =
      mongoose.isValidObjectId(navigation.id) &&
      (await model.exists({ _id: navigation.id }));
    if (!exists) {
      return {
        error: `No ${navigation.screen} has id "${navigation.id}". Search first and use an id from the results.`,
      };
    }
  }
  context.navigateTo = navigation;
  return { opened: navigation.screen };
};

const toolRunners: Record<
  string,
  (args: any, context: AssistantToolContext) => unknown
> = {
  search_meals: searchMeals,
  search_restaurants: searchRestaurants,
  search_bloggers: searchBloggers,
  get_favorite_meals: (_args, context) => getFavoriteMeals(context),
  recommend_meals: (_args, context) => recommendMeals(context),
  navigate,
};

export const runAssistantTool = async (
  toolCall: ToolCall,
  context: AssistantToolContext,
) => {
  const runTool = toolRunners[toolCall.function.name];
  if (!runTool) return { error: `Unknown tool ${toolCall.function.name}` };
  try {
    return await runTool(
      JSON.parse(toolCall.function.arguments || "{}"),
      context,
    );
  } catch (error) {
    return { error: (error as Error).message };
  }
};
