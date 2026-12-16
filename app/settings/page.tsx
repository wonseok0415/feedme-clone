import { redirect } from "next/navigation";

import { ProfileForm } from "@/components/profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const supabase = await createClient();

  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) {
    redirect("/auth/login?next=%2Fsettings");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, display_name, created_at, updated_at")
    .eq("id", userId)
    .single();

  return (
    <div className="mx-auto w-full max-w-sm flex-1 p-6 md:p-10">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-medium tracking-normal">설정</CardTitle>
          <CardDescription>프로필 정보를 확인하고 표시 이름을 바꿀 수 있습니다.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm
            userId={userId}
            email={profile?.email ?? ""}
            initialDisplayName={profile?.display_name ?? ""}
          />
        </CardContent>
      </Card>
    </div>
  );
}
