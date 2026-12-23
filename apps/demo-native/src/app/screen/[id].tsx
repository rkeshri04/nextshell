import { useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect } from "react";
import { PortalHost } from "react-native-teleport";
import { useShell } from "../../experiment";

export default function PushedScreen() {
  const { id, path } = useLocalSearchParams<{ id: string; path: string }>();
  const { mode, page, mark, prepareSpare, focused, removed } = useShell();
  const navigation = useNavigation();

  useFocusEffect(useCallback(() => focused(id), [focused, id]));
  useEffect(() => () => removed(id), [removed, id]);
  useEffect(() => {
    const on = navigation.addListener as unknown as (
      type: string,
      listener: (event: { data: { closing: boolean } }) => void,
    ) => () => void;
    const stopStart = on("transitionStart", (e) => !e.data.closing && mark("pushStart"));
    const stopEnd = on("transitionEnd", (e) => {
      if (e.data.closing) return;
      mark("pushEnd");
      prepareSpare();
    });
    return () => {
      stopStart();
      stopEnd();
    };
  }, [navigation, mark, prepareSpare]);

  return mode === "C" ? <PortalHost name={id} style={{ flex: 1 }} /> : page(id, path);
}
