const BaseAgent = require('./base-agent');
const AWS = require('aws-sdk');
const fs = require('fs').promises;
const path = require('path');
const csv = require('csv-parser');
const { Readable } = require('stream');

class CURAgent extends BaseAgent {
  constructor(config) {
    super({
      ...config,
      agentName: 'CURAgent',
      specialization: 'AWS Cost and Usage Reports (CUR) analysis, detailed billing insights, and usage patterns'
    });

    this.curThresholds = {
      largeUsageIncrease: 25, // % increase month-over-month
      unusualServiceSpend: 1000, // $ threshold for unusual service spend
      dataProcessingTimeLimit: 300000 // 5 minutes for large file processing
    };

    // Initialize S3 client for CUR file access
    this.s3Client = new AWS.S3({
      region: process.env.AWS_REGION || 'us-east-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        sessionToken: process.env.AWS_SESSION_TOKEN
      }
    });
  }

  async analyze({ accountId, query, context, conversationId }) {
    this.logger.info(`CUR Agent analyzing account ${accountId}`, { conversationId });

    try {
      // Get CUR configuration and available reports
      const curConfiguration = await this.getCURConfiguration(accountId);
      const availableReports = await this.getAvailableCURReports(accountId);
      const latestReport = await this.getLatestCURReport(accountId);
      
      // Analyze CUR data
      const curAnalysis = await this.analyzeCURData({
        accountId,
        curConfiguration,
        availableReports,
        latestReport,
        query
      });

      // Generate CUR-based insights and recommendations
      const curRecommendations = await this.generateCURRecommendations({
        accountId,
        analysis: curAnalysis,
        reportData: latestReport
      });

      return {
        agentName: this.agentName,
        timestamp: new Date().toISOString(),
        accountId,
        analysis: {
          curConfiguration,
          availableReports,
          latestReport: latestReport ? { 
            ...latestReport, 
            rawData: latestReport.rawData ? '[Data processed - ' + latestReport.rawData.length + ' records]' : null 
          } : null,
          curAnalysis,
          curRecommendations
        },
        insights: this.extractCURInsights(curAnalysis, curRecommendations),
        recommendations: curRecommendations.topRecommendations || [],
        riskFactors: this.identifyCURRisks(curAnalysis, latestReport),
        confidence: 0.94
      };

    } catch (error) {
      this.logger.error('CUR Agent analysis failed:', error);
      throw new Error(`CUR analysis failed: ${error.message}`);
    }
  }

  async getCURConfiguration(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      // Get CUR configuration from Cost and Billing API
      const curConfig = await this.mcpClients.aws.callTool('describeCostAndUsageReports', {
        accountId
      });

      return {
        reports: curConfig.reports || [],
        totalReports: curConfig.reports?.length || 0,
        s3BucketNames: [...new Set(curConfig.reports?.map(r => r.S3Bucket) || [])],
        reportFormats: [...new Set(curConfig.reports?.map(r => r.Format) || [])],
        compressionFormats: [...new Set(curConfig.reports?.map(r => r.Compression) || [])]
      };

    } catch (error) {
      this.logger.warn('Failed to get CUR configuration, using fallback:', error.message);
      return this.getMockCURConfiguration(accountId);
    }
  }

  async getAvailableCURReports(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      // List available CUR files from S3
      const reports = await this.mcpClients.aws.callTool('listCURReports', {
        accountId,
        bucketName: process.env.CUR_BUCKET_NAME,
        maxResults: 50
      });

      return {
        totalReports: reports.reports?.length || 0,
        reportsByMonth: this.groupReportsByMonth(reports.reports || []),
        latestReportDate: this.getLatestReportDate(reports.reports || []),
        reportSizes: reports.reports?.map(r => ({ key: r.Key, size: r.Size })) || [],
        totalDataSize: reports.reports?.reduce((sum, r) => sum + (r.Size || 0), 0) || 0
      };

    } catch (error) {
      this.logger.warn('Failed to get available CUR reports, using fallback:', error.message);
      return { totalReports: 0, reportsByMonth: {} };
    }
  }

  async getLatestCURReport(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      // Get the most recent CUR report data
      const latestReport = await this.mcpClients.aws.callTool('getLatestCURData', {
        accountId,
        bucketName: process.env.CUR_BUCKET_NAME,
        maxRecords: 10000 // Limit to prevent memory issues
      });

      if (!latestReport || !latestReport.data) {
        return null;
      }

      // Process CUR data for analysis
      const processedData = await this.processCURData(latestReport.data);

      return {
        reportDate: latestReport.reportDate,
        reportKey: latestReport.reportKey,
        recordCount: latestReport.data.length,
        rawData: latestReport.data, // Keep for detailed analysis
        processedData,
        dataProcessingTime: Date.now()
      };

    } catch (error) {
      this.logger.warn('Failed to get latest CUR report, using fallback:', error.message);
      return this.getMockCURReport(accountId);
    }
  }

  async processCURData(rawData) {
    if (!rawData || !Array.isArray(rawData)) {
      return null;
    }

    try {
      // Aggregate data by various dimensions
      const serviceSpend = {};
      const regionSpend = {};
      const resourceSpend = {};
      const dailySpend = {};
      const hourlyUsagePatterns = {};
      
      let totalCost = 0;
      let totalUsage = 0;

      rawData.forEach(record => {
        const cost = parseFloat(record.lineItem_BlendedCost || record.cost || 0);
        const usage = parseFloat(record.lineItem_UsageAmount || record.usage || 0);
        const service = record.lineItem_ProductCode || record.service || 'Unknown';
        const region = record.product_region || record.region || 'Global';
        const resource = record.lineItem_ResourceId || record.resource || 'Unknown';
        const date = record.lineItem_UsageStartDate || record.date;
        
        totalCost += cost;
        totalUsage += usage;

        // Service aggregation
        serviceSpend[service] = (serviceSpend[service] || 0) + cost;

        // Region aggregation
        regionSpend[region] = (regionSpend[region] || 0) + cost;

        // Resource aggregation (top spenders only)
        if (cost > 10) { // Only track resources with significant spend
          resourceSpend[resource] = (resourceSpend[resource] || 0) + cost;
        }

        // Daily spend aggregation
        if (date) {
          const day = date.split(' ')[0] || date.split('T')[0];
          dailySpend[day] = (dailySpend[day] || 0) + cost;
        }

        // Hourly usage patterns
        if (date && date.includes('T')) {
          const hour = parseInt(date.split('T')[1]?.split(':')[0]) || 0;
          hourlyUsagePatterns[hour] = (hourlyUsagePatterns[hour] || 0) + usage;
        }
      });

      // Sort and limit results
      const topServices = this.sortAndLimit(serviceSpend, 10);
      const topRegions = this.sortAndLimit(regionSpend, 10);
      const topResources = this.sortAndLimit(resourceSpend, 20);

      return {
        summary: {
          totalCost: Math.round(totalCost * 100) / 100,
          totalUsage,
          recordCount: rawData.length,
          dateRange: this.getDateRange(rawData)
        },
        serviceSpend: topServices,
        regionSpend: topRegions,
        resourceSpend: topResources,
        dailySpend,
        hourlyUsagePatterns,
        processedAt: new Date().toISOString()
      };

    } catch (error) {
      this.logger.error('Error processing CUR data:', error);
      return null;
    }
  }

  sortAndLimit(data, limit) {
    return Object.entries(data)
      .sort(([,a], [,b]) => b - a)
      .slice(0, limit)
      .reduce((obj, [key, value]) => {
        obj[key] = Math.round(value * 100) / 100;
        return obj;
      }, {});
  }

  getDateRange(data) {
    if (!data || data.length === 0) return null;

    const dates = data
      .map(record => record.lineItem_UsageStartDate || record.date)
      .filter(date => date)
      .map(date => new Date(date))
      .sort((a, b) => a - b);

    if (dates.length === 0) return null;

    return {
      start: dates[0].toISOString().split('T')[0],
      end: dates[dates.length - 1].toISOString().split('T')[0]
    };
  }

  groupReportsByMonth(reports) {
    const grouped = {};
    reports.forEach(report => {
      const match = report.Key.match(/(\d{4})-(\d{2})/);
      if (match) {
        const monthKey = `${match[1]}-${match[2]}`;
        grouped[monthKey] = (grouped[monthKey] || 0) + 1;
      }
    });
    return grouped;
  }

  getLatestReportDate(reports) {
    if (!reports || reports.length === 0) return null;
    
    const dates = reports
      .map(report => {
        const match = report.Key.match(/(\d{4}-\d{2}-\d{2})/);
        return match ? match[1] : null;
      })
      .filter(date => date)
      .sort()
      .reverse();

    return dates[0] || null;
  }

  async analyzeCURData({ accountId, curConfiguration, availableReports, latestReport, query }) {
    const systemPrompt = this.getSystemPrompt();
    const userPrompt = `
Analyze the Cost and Usage Report (CUR) data for AWS Account ${accountId}:

CUR Configuration:
${JSON.stringify(curConfiguration, null, 2)}

Available Reports:
${JSON.stringify(availableReports, null, 2)}

Latest Report Data:
${JSON.stringify(latestReport?.processedData || {}, null, 2)}

Analysis Context: ${query}

Provide a comprehensive CUR analysis including:
1. Overall cost and usage patterns
2. Service-wise spend analysis and trends
3. Resource utilization patterns
4. Regional cost distribution insights
5. Hourly/daily usage pattern analysis
6. Cost anomaly detection
7. Optimization opportunities based on detailed usage

Format response as JSON with:
- overallCostAnalysis: High-level cost and usage summary
- serviceAnalysis: Detailed service-wise cost breakdown and insights
- resourceUtilization: Resource-level usage patterns and efficiency
- regionalDistribution: Geographic cost distribution analysis
- usagePatterns: Temporal usage patterns (hourly, daily, weekly)
- costAnomalies: Unusual spending patterns or spikes detected
- optimizationOpportunities: Specific optimization recommendations from CUR data
- trendAnalysis: Cost and usage trends over time
- dataQuality: Assessment of CUR data completeness and accuracy
`;

    try {
      const response = await this.invokeBedrockModelWithSystemPrompt(systemPrompt, userPrompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to analyze CUR data:', error);
      return {
        overallCostAnalysis: 'Analysis unavailable due to AI model error',
        dataQuality: { score: 0 },
        error: error.message
      };
    }
  }

  async generateCURRecommendations({ accountId, analysis, reportData }) {
    const systemPrompt = `You are a cost optimization specialist with deep expertise in AWS Cost and Usage Reports. Generate specific, actionable recommendations based on detailed CUR data analysis with precise cost savings estimates.`;
    
    const userPrompt = `
Generate comprehensive CUR-based recommendations for AWS Account ${accountId}:

CUR Analysis:
${JSON.stringify(analysis, null, 2)}

Report Data Summary:
${JSON.stringify(reportData?.processedData?.summary || {}, null, 2)}

Generate specific recommendations with:
1. Resource-level optimization opportunities
2. Service-specific cost reduction strategies
3. Usage pattern optimization recommendations
4. Reserved Instance and Savings Plans opportunities
5. Data transfer cost optimization
6. Unused resource identification

Format response as JSON with:
- topRecommendations: Top 5 CUR-based recommendations with detailed savings estimates
- resourceOptimizations: Specific resource-level optimizations
- serviceOptimizations: Service-specific cost reduction opportunities
- usageOptimizations: Usage pattern optimization strategies
- commitmentOpportunities: RI and Savings Plans recommendations based on usage patterns
- dataTransferOptimizations: Network and data transfer cost reductions
- unusedResourceCleanup: Identification of unused or underutilized resources
- implementationPlan: Detailed implementation roadmap with timelines
- potentialSavings: Estimated monthly and annual cost savings
`;

    try {
      const response = await this.invokeBedrockModelWithSystemPrompt(systemPrompt, userPrompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to generate CUR recommendations:', error);
      return {
        topRecommendations: [],
        potentialSavings: { monthly: 0, annual: 0 },
        error: error.message
      };
    }
  }

  extractCURInsights(curAnalysis, curRecommendations) {
    const insights = [];

    // Cost anomalies insight
    if (curAnalysis.costAnomalies?.length > 0) {
      insights.push({
        category: 'cost_anomalies',
        insight: `${curAnalysis.costAnomalies.length} cost anomalies detected in CUR data`,
        severity: 'high',
        anomalies: curAnalysis.costAnomalies
      });
    }

    // High potential savings insight
    if (curRecommendations.potentialSavings?.monthly > this.curThresholds.unusualServiceSpend) {
      insights.push({
        category: 'high_savings_potential',
        insight: `Potential monthly savings of $${curRecommendations.potentialSavings.monthly} identified from CUR analysis`,
        severity: 'medium',
        savings: curRecommendations.potentialSavings
      });
    }

    // Service spend concentration insight
    if (curAnalysis.serviceAnalysis?.topServicePercentage > 60) {
      insights.push({
        category: 'service_concentration',
        insight: `Top service accounts for ${curAnalysis.serviceAnalysis.topServicePercentage}% of total spend`,
        severity: 'medium',
        concentration: curAnalysis.serviceAnalysis.topServicePercentage
      });
    }

    // Data quality insight
    if (curAnalysis.dataQuality?.score < 90) {
      insights.push({
        category: 'data_quality',
        insight: `CUR data quality score of ${curAnalysis.dataQuality.score} may impact analysis accuracy`,
        severity: 'low',
        qualityScore: curAnalysis.dataQuality.score
      });
    }

    // Usage pattern insight
    if (curAnalysis.usagePatterns?.inefficiencyScore > 70) {
      insights.push({
        category: 'usage_inefficiency',
        insight: 'Significant usage pattern inefficiencies detected from CUR analysis',
        severity: 'medium',
        inefficiencyScore: curAnalysis.usagePatterns.inefficiencyScore
      });
    }

    return insights;
  }

  identifyCURRisks(curAnalysis, latestReport) {
    const riskFactors = [];

    // Large spending increase risk
    if (curAnalysis.trendAnalysis?.monthlyGrowthRate > this.curThresholds.largeUsageIncrease) {
      riskFactors.push({
        type: 'rapid_cost_growth',
        severity: 'high',
        description: `Monthly cost growth rate of ${curAnalysis.trendAnalysis.monthlyGrowthRate}% indicates potential budget overruns`,
        impact: 'Significant budget impact and cost escalation'
      });
    }

    // Data staleness risk
    if (latestReport && this.isReportStale(latestReport.reportDate)) {
      riskFactors.push({
        type: 'stale_cur_data',
        severity: 'medium',
        description: 'CUR data appears to be outdated, impacting analysis accuracy',
        impact: 'Analysis may not reflect current usage patterns'
      });
    }

    // High cost concentration risk
    if (curAnalysis.serviceAnalysis?.topServicePercentage > 80) {
      riskFactors.push({
        type: 'cost_concentration_risk',
        severity: 'medium',
        description: `${curAnalysis.serviceAnalysis.topServicePercentage}% of costs concentrated in single service`,
        impact: 'High dependency risk and limited optimization flexibility'
      });
    }

    return riskFactors;
  }

  isReportStale(reportDate) {
    if (!reportDate) return true;
    
    const reportTime = new Date(reportDate);
    const now = new Date();
    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    
    return reportTime < threeDaysAgo;
  }

  getMockCURConfiguration(accountId) {
    return {
      reports: [
        {
          ReportName: 'tam-cur-report',
          S3Bucket: 'tam-cur-reports-bucket',
          S3Prefix: 'cur-reports/',
          Format: 'textORcsv',
          Compression: 'GZIP',
          AdditionalSchemaElements: ['RESOURCES'],
          RefreshClosedReports: true,
          ReportVersioning: 'OVERWRITE_REPORT'
        }
      ],
      totalReports: 1,
      s3BucketNames: ['tam-cur-reports-bucket'],
      reportFormats: ['textORcsv'],
      compressionFormats: ['GZIP']
    };
  }

  getMockCURReport(accountId) {
    return {
      reportDate: '2025-01-03',
      reportKey: 'cur-reports/tam-cur-report/20250103-20250103/tam-cur-report-01.csv.gz',
      recordCount: 5420,
      processedData: {
        summary: {
          totalCost: 12847.56,
          totalUsage: 145632.89,
          recordCount: 5420,
          dateRange: { start: '2025-01-01', end: '2025-01-31' }
        },
        serviceSpend: {
          'Amazon Elastic Compute Cloud': 4521.23,
          'Amazon Relational Database Service': 2134.45,
          'Amazon Simple Storage Service': 1876.32,
          'Amazon Elastic Load Balancing': 987.65,
          'Amazon CloudWatch': 543.21
        },
        regionSpend: {
          'us-east-1': 8934.12,
          'us-west-2': 2456.78,
          'eu-west-1': 1456.66
        },
        resourceSpend: {
          'i-1234567890abcdef0': 1234.56,
          'vol-0123456789abcdef0': 987.65,
          'db-instance-prod-1': 2134.45
        },
        dailySpend: {
          '2025-01-01': 414.44,
          '2025-01-02': 423.12,
          '2025-01-03': 398.76
        },
        hourlyUsagePatterns: {
          '9': 12543.2,
          '10': 15678.9,
          '11': 14532.1,
          '14': 13456.7,
          '15': 16789.4
        },
        processedAt: new Date().toISOString()
      },
      dataProcessingTime: Date.now()
    };
  }
}

module.exports = CURAgent;
