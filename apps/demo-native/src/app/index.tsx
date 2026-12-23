import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useShell } from "../experiment";

export default function Root() {
  const { page, focused } = useShell();
  useFocusEffect(useCallback(() => focused("root"), [focused]));
  return page("root", "/");
}
