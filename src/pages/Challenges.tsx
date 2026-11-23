
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import ChallengeTable from "@/components/challenges/ChallengeTable";
import ChallengeFilters from "@/components/challenges/ChallengeFilters";
import ChallengeStats from "@/components/challenges/ChallengeStats";
import ChallengeDetailDialog from "@/components/challenges/ChallengeDetailDialog";

import { getChallenges } from "@/lib/challengesAdminApi";
import { queryKeys } from "@/lib/queryKeys";

const Challenges = () => {
  const [activeTab, setActiveTab] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [page] = useState(1);

  const [detailChallengeId, setDetailChallengeId] = useState<string | null>(null);

  // Tab → status mapping: "running" tab maps to status 5
  const tabStatusMap: Record<string, string> = {
    running: "5",
    pending: "1",
    completed: "6",
    banned: "",
  };
  const effectiveStatus = activeTab !== "all" ? (tabStatusMap[activeTab] ?? "all") : selectedStatus;
  const isBannedTab = activeTab === "banned";

  // "all" is the sentinel meaning no filter — strip it before sending to the API
  const apiStatus = effectiveStatus && effectiveStatus !== "all" ? Number(effectiveStatus) : undefined;
  const apiType = selectedType && selectedType !== "all" ? Number(selectedType) : undefined;

  const challengesQuery = useQuery({
    queryKey: queryKeys.challenges(selectedStatus, selectedType, search, page),
    queryFn: () =>
      getChallenges({
        status: apiStatus,
        challenge_type: apiType,
        search: search || undefined,
        page,
      }),
  });

  const allData = challengesQuery.data;
  const allResults = allData?.results ?? [];
  const challenges = isBannedTab
    ? allResults.filter((c) => c.is_banned_by_admin || c.is_paused_by_admin)
    : activeTab !== "all"
    ? allResults.filter((c) => c.status_display.toLowerCase() === activeTab || c.status === Number(effectiveStatus))
    : allResults;

  const resetFilters = () => {
    setSelectedType("all");
    setSelectedStatus("all");
    setSearchInput("");
    setSearch("");
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Challenges Management</h1>
          <p className="text-muted-foreground">Review and moderate user challenges.</p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <div className="flex justify-between items-center">
            <TabsList>
              <TabsTrigger value="all">All Challenges</TabsTrigger>
              <TabsTrigger value="running">Running</TabsTrigger>
              <TabsTrigger value="pending">Pending</TabsTrigger>
              <TabsTrigger value="completed">Completed</TabsTrigger>
              <TabsTrigger value="banned">Banned</TabsTrigger>
            </TabsList>
          </div>

          <ChallengeFilters
            searchQuery={searchInput}
            setSearchQuery={setSearchInput}
            selectedType={selectedType}
            setSelectedType={setSelectedType}
            selectedStatus={selectedStatus}
            setSelectedStatus={setSelectedStatus}
            isFiltersOpen={isFiltersOpen}
            setIsFiltersOpen={setIsFiltersOpen}
            resetFilters={resetFilters}
            onSearch={() => setSearch(searchInput)}
          />

          <TabsContent value={activeTab} className="space-y-4">
            <Card>
              <CardContent className="p-0">
                {challengesQuery.isLoading ? (
                  <div className="h-40 flex items-center justify-center text-muted-foreground">Loading...</div>
                ) : challengesQuery.isError ? (
                  <div className="p-4 text-sm text-destructive">Failed to load challenges.</div>
                ) : (
                  <ChallengeTable
                    challenges={challenges}
                    onViewChallenge={(ch) => setDetailChallengeId(ch.id)}
                  />
                )}
              </CardContent>
            </Card>

            <ChallengeStats challenges={allResults} totalCount={allData?.count ?? 0} />
          </TabsContent>
        </Tabs>
      </div>

      <ChallengeDetailDialog
        challengeId={detailChallengeId}
        open={!!detailChallengeId}
        onOpenChange={(open) => { if (!open) setDetailChallengeId(null); }}
      />
    </DashboardLayout>
  );
};

export default Challenges;
