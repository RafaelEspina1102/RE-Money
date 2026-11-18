import {
  ArrowLeftRight,
  Baby,
  Banknote,
  Bike,
  Book,
  Briefcase,
  Building2,
  Bus,
  Car,
  Circle,
  Coffee,
  Coins,
  CreditCard,
  Dog,
  Droplet,
  Dumbbell,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  Handshake,
  HeartPulse,
  House,
  Landmark,
  type LucideIcon,
  Motorbike,
  Music,
  Phone,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Tv,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
} from "lucide-react-native";
import { View } from "react-native";

/**
 * Icons are stored in the database by key. Unknown keys fall back to `circle`,
 * so renaming the icon set never breaks existing rows.
 */
export const ICONS: Record<string, LucideIcon> = {
  wallet: Wallet,
  landmark: Landmark,
  "credit-card": CreditCard,
  "piggy-bank": PiggyBank,
  banknote: Banknote,
  coins: Coins,
  "hand-coins": HandCoins,
  smartphone: Smartphone,
  briefcase: Briefcase,
  "trending-up": TrendingUp,
  gift: Gift,
  "shopping-cart": ShoppingCart,
  "shopping-bag": ShoppingBag,
  utensils: Utensils,
  coffee: Coffee,
  car: Car,
  bus: Bus,
  bike: Bike,
  motorbike: Motorbike,
  fuel: Fuel,
  plane: Plane,
  house: House,
  "building-2": Building2,
  zap: Zap,
  droplet: Droplet,
  wifi: Wifi,
  phone: Phone,
  tv: Tv,
  "heart-pulse": HeartPulse,
  pill: Pill,
  dumbbell: Dumbbell,
  "graduation-cap": GraduationCap,
  book: Book,
  shirt: Shirt,
  scissors: Scissors,
  sparkles: Sparkles,
  film: Film,
  music: Music,
  "gamepad-2": Gamepad2,
  baby: Baby,
  dog: Dog,
  wrench: Wrench,
  receipt: Receipt,
  tag: Tag,
  handshake: Handshake,
  "arrow-left-right": ArrowLeftRight,
  circle: Circle,
};

export const ACCOUNT_ICON_KEYS = [
  "wallet",
  "landmark",
  "credit-card",
  "piggy-bank",
  "banknote",
  "coins",
  "smartphone",
  "briefcase",
  "building-2",
  "hand-coins",
];

export const CATEGORY_ICON_KEYS = Object.keys(ICONS).filter(
  (key) => key !== "arrow-left-right" && key !== "circle",
);

export function AppIcon({ name, size = 20, color }: { name: string; size?: number; color: string }) {
  const Icon = ICONS[name] ?? Circle;
  return <Icon size={size} color={color} strokeWidth={2} />;
}

/** A coloured circle with a white icon, used for categories/accounts. */
export function IconBadge({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <AppIcon name={name} size={size * 0.5} color="#FFFFFF" />
    </View>
  );
}
