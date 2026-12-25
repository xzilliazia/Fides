import { Redirect } from "expo-router";
import { useAuth } from "../context/AuthContext";

export default function IndexScreen() {
  const { session, locked } = useAuth();
  return <Redirect href={session && !locked ? "/home" : "/login"} />;
}
